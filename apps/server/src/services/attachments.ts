import { randomUUID } from 'node:crypto'
import { type AttachmentDTO, attachmentMoveInput, attachmentRenameInput, clip, mediaKind, withoutBidiControls } from '@orqevio/shared'
import { eq, sql } from 'drizzle-orm'
import { type Actor, actorRef } from '../auth/actor'
import { attachments, cards, pages } from '../db/schema'
import { byteRange } from '../lib/byte-range'
import { AppError, badRequest, notFound, uninstalled } from '../lib/errors'
import { LengthMismatchError, exactLength, peek } from '../lib/upload-stream'
import { parse } from '../lib/validate'
import type { Access } from './access'
import type { ActivityService } from './activity'
import type { Deps } from './deps'
import type { HistoryService } from './history'
import type { TrashService } from './trash'

/** Raster images are rendered inline; everything else (SVG and PDF included) is served as a download. */
const INLINE_IMAGES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif'])
/**
 * Sent with its own type: a picture, and video and audio a browser plays, for a page to play them
 * (opened on their own, they are downloaded all the same). Anything else is sent as bytes.
 */
const typed = (mimeType: string) => INLINE_IMAGES.has(mimeType) || mediaKind(mimeType) !== null

export const toAttachmentDTO = (a: typeof attachments.$inferSelect): AttachmentDTO => ({
  id: a.id,
  // Names stored before 1.2.1 may still hold them.
  filename: withoutBidiControls(a.filename),
  mimeType: a.mimeType,
  size: a.size,
  url: `/api/attachments/${a.id}`,
  isImage: INLINE_IMAGES.has(a.mimeType),
  createdAt: a.createdAt.toISOString(),
})

/** A file sent as the raw request body. */
export interface IncomingFile {
  body: ReadableStream<Uint8Array> | null
  /** Content-Length; NaN when the client did not send it. */
  size: number
  name: string
  type: string
}

const MAX_FILENAME = 180

/**
 * A name safe to store and send back, at most 180 characters, keeping its extension when cut. It is
 * cut between characters as people see them, never inside an emoji: half of one would show as �.
 */
export function safeFilename(name: string) {
  const cleaned = withoutBidiControls(name).replace(/[\\/\u0000-\u001f\u007f"]/g, '_').trim()
  if (cleaned.length <= MAX_FILENAME) return cleaned || 'file'
  const ext = /\.[^.\s]{1,16}$/.exec(cleaned)?.[0] ?? ''
  return clip(cleaned, MAX_FILENAME - ext.length).trimEnd() + ext
}

/** Detects common formats from magic bytes so the stored type does not trust the browser blindly. */
function sniff(bytes: Uint8Array, declared: string): string {
  const hex = Buffer.from(bytes.subarray(0, 12)).toString('hex')
  if (hex.startsWith('89504e47')) return 'image/png'
  if (hex.startsWith('ffd8ff')) return 'image/jpeg'
  if (hex.startsWith('47494638')) return 'image/gif'
  if (hex.startsWith('52494646') && hex.slice(16, 24) === '57454250') return 'image/webp'
  // ISO base media: `ftyp` at byte 4, then the brand (AVIF stills and sequences).
  if (hex.slice(8, 16) === '66747970' && ['61766966', '61766973'].includes(hex.slice(16, 24))) return 'image/avif'
  // `%PDF-`, as the viewer asks for (see pdfViewable).
  if (hex.startsWith('255044462d')) return 'application/pdf'
  // Said to be a picture or a PDF but none: kept as plain bytes, never shown as one.
  if (INLINE_IMAGES.has(declared) || declared === 'application/pdf') return 'application/octet-stream'
  return /^[\w.+-]+\/[\w.+-]+$/.test(declared) ? declared : 'application/octet-stream'
}

const PDF_MAGIC = new TextEncoder().encode('%PDF-')

/**
 * Whether a file is shown in the app's own PDF viewer: a PDF, by its type and by its first bytes
 * (a file only said to be one is still downloaded), attached to a page or a card. It is then sent
 * inline and may be framed by the app itself, still sandboxed (see the attachments route).
 *
 * Never a file of the vault: the vault keeps none on the server today, and one it ever keeps must
 * never be shown inline nor framed, whatever it is. Hence a page or a card, and nothing else.
 */
export function pdfViewable(row: { pageId: string | null; cardId: string | null; mimeType: string }, head: Uint8Array) {
  if (!row.pageId && !row.cardId) return false
  return row.mimeType === 'application/pdf' && head.length >= PDF_MAGIC.length && PDF_MAGIC.every((byte, i) => head[i] === byte)
}

function rethrowLength(error: unknown): never {
  if (error instanceof LengthMismatchError) throw new AppError(400, 'upload_incomplete', 'The upload was interrupted or did not match its size')
  throw error
}

/** The page or card whose history a file belongs to. */
const ownerOf = (row: { pageId: string | null; cardId: string | null }) =>
  row.pageId ? { entityType: 'page' as const, entityId: row.pageId } : { entityType: 'card' as const, entityId: row.cardId! }

export class AttachmentService {
  constructor(
    private readonly deps: Deps,
    private readonly access: Access,
    private readonly activity: ActivityService,
    private readonly trash: TrashService,
    private readonly history: HistoryService,
  ) {}

  /**
   * Streams the file straight to storage: memory and CPU stay flat whatever its
   * size, which matters on Cloudflare (128 MB per copy, CPU billed per request).
   */
  /** Uploads still running, which uninstalling waits for (see close). */
  private readonly inFlight = new Set<Promise<unknown>>()
  /** Why uploads are refused for now: the copy being uninstalled, or a backup being put back. */
  private closed: 'uninstalling' | 'restoring' | null = null

  async upload(actor: Actor, target: { pageId?: string; cardId?: string }, file: IncomingFile): Promise<AttachmentDTO> {
    if (this.closed === 'restoring') throw new AppError(409, 'restoring', 'A backup is being restored: upload the file again in a moment')
    if (this.closed) throw uninstalled()
    const work = this.store(actor, target, file)
    this.inFlight.add(work)
    try {
      return await work
    } finally {
      this.inFlight.delete(work)
    }
  }

  /**
   * Refuses new uploads and waits for the running ones, so that deleting every stored
   * file afterwards cannot miss one still being written. reopen() undoes it.
   */
  async close(reason: 'uninstalling' | 'restoring' = 'uninstalling') {
    this.closed = reason
    await Promise.allSettled([...this.inFlight])
  }

  reopen() {
    this.closed = null
  }

  private async store(actor: Actor, target: { pageId?: string; cardId?: string }, file: IncomingFile): Promise<AttachmentDTO> {
    this.access.requireScope(actor, target.pageId ? 'docs:write' : 'tasks:write')
    if (/^multipart\/form-data/i.test(file.type)) {
      throw new AppError(415, 'raw_upload_required', 'Send the file itself as the request body, with its name in the X-File-Name header')
    }
    if (!Number.isSafeInteger(file.size) || file.size < 0) throw new AppError(411, 'length_required', 'Content-Length is required')
    if (file.size === 0 || !file.body) throw new AppError(400, 'file_empty', 'The file is empty')
    if (file.size > this.deps.env.maxUploadBytes) {
      throw new AppError(413, 'file_too_large', `Files are limited to ${Math.round(this.deps.env.maxUploadBytes / 1048576)} MB`)
    }
    let workspaceId: string
    let event: { pageId?: string; cardId?: string; boardId?: string; projectId?: string }
    if (target.pageId) {
      const [page] = await this.deps.db.select().from(pages).where(eq(pages.id, target.pageId))
      if (!page) throw notFound('Page')
      await this.access.project(actor, page.workspaceId, page.projectId, 'Page')
      workspaceId = page.workspaceId
      event = { pageId: page.id, projectId: page.projectId }
    } else if (target.cardId) {
      const [card] = await this.deps.db.select().from(cards).where(eq(cards.id, target.cardId))
      if (!card) throw notFound('Card')
      await this.access.board(actor, card.workspaceId, card.boardId, 'Card')
      workspaceId = card.workspaceId
      event = { cardId: card.id, boardId: card.boardId }
    } else {
      throw badRequest('pageId or cardId is required')
    }
    const id = randomUUID()
    const storageKey = `${workspaceId}/${id}`
    const { head, stream } = await peek(file.body.pipeThrough(exactLength(file.size)), 12).catch(rethrowLength)
    const mimeType = sniff(head, file.type.split(';')[0]!.trim().toLowerCase())
    await this.deps.storage.put(storageKey, stream, file.size, mimeType).catch(rethrowLength)
    let row: typeof attachments.$inferSelect
    try {
      row = this.insert(actor, workspaceId, id, target, file, mimeType, storageKey)
    } catch (error) {
      // Not kept (its page or card went to the trash while it went up, say): nor is its file.
      await this.deps.storage.delete(storageKey).catch(() => {})
      throw error
    }
    await this.activity.emit(workspaceId, { action: 'attachment.created', actor: actorRef(actor), ...event })
    return toAttachmentDTO(row)
  }

  private insert(
    actor: Actor,
    workspaceId: string,
    id: string,
    target: { pageId?: string; cardId?: string },
    file: IncomingFile,
    mimeType: string,
    storageKey: string,
  ) {
    return this.deps.db.transaction((tx) => {
      // Uploading takes a while: what it goes to may be gone by now, or moved out of reach.
      const owner = target.pageId
        ? tx.select({ id: pages.id }).from(pages).where(eq(pages.id, target.pageId)).get()
        : tx.select({ id: cards.id }).from(cards).where(eq(cards.id, target.cardId!)).get()
      if (!owner) throw notFound(target.pageId ? 'Page' : 'Card')
      this.access.requireReach(actor, tx, target, target.pageId ? 'Page' : 'Card')
      const row = tx
        .insert(attachments)
        .values({
          id,
          workspaceId,
          pageId: target.pageId ?? null,
          cardId: target.pageId ? null : (target.cardId ?? null),
          filename: safeFilename(file.name),
          mimeType,
          size: file.size,
          storageKey,
          createdByUserId: actor.userId,
        })
        .returning()
        .get()
      this.history.record(tx, actor, workspaceId, { ...ownerOf(row), kind: 'attachment.created', subjectId: row.id, meta: { name: row.filename } })
      return row
    })
  }

  /** The file, or the bytes of it an HTTP `Range` header asks for (`range` says which: null for the whole file). */
  /**
   * A file to send. `view`: asked for to be shown in the app's own viewer (a PDF in a page, see
   * pdfViewable); answered only when it is one, with what tells it so.
   */
  async open(actor: Actor, attachmentId: string, rangeHeader?: string, view = false) {
    const [row] = await this.deps.db.select().from(attachments).where(eq(attachments.id, attachmentId))
    if (!row) throw notFound('Attachment')
    // The project first: a missing scope must not tell a limited access that the file is there.
    this.access.requireReach(actor, this.deps.db, row, 'Attachment')
    this.access.requireScope(actor, row.pageId ? 'docs:read' : 'tasks:read')
    await this.access.workspace(actor, row.workspaceId)
    const range = byteRange(rangeHeader, row.size)
    if (range === 'unsatisfiable') throw new AppError(416, 'range_not_satisfiable', 'The range asked for is outside the file', undefined, { 'Content-Range': `bytes */${row.size}` })
    if (view && !pdfViewable(row, await this.head(row.storageKey))) throw new AppError(415, 'not_viewable', 'Only a PDF of a page or a card is shown in the app')
    const body = await this.deps.storage.stream(row.storageKey, range ?? undefined)
    if (!body) throw notFound('Attachment')
    return { meta: row, inline: INLINE_IMAGES.has(row.mimeType), typed: typed(row.mimeType), range, body, view }
  }

  /** The first bytes of a stored file, which say what it really is. */
  private async head(storageKey: string) {
    const body = await this.deps.storage.stream(storageKey, { start: 0, end: PDF_MAGIC.length - 1 })
    if (!body) throw notFound('Attachment')
    return new Uint8Array(await new Response(body).arrayBuffer())
  }

  /** To the trash. Agents need write access to where it is, and to be allowed to delete and move. */
  async remove(actor: Actor, attachmentId: string) {
    this.access.requireScope(actor, 'organize')
    const [row] = await this.deps.db.select().from(attachments).where(eq(attachments.id, attachmentId))
    if (!row) throw notFound('Attachment')
    this.access.requireReach(actor, this.deps.db, row, 'Attachment')
    this.access.requireScope(actor, row.pageId ? 'docs:write' : 'tasks:write')
    await this.access.workspace(actor, row.workspaceId)
    // The file stays until the attachment leaves the trash.
    const trashId = this.deps.db.transaction((tx) => {
      const trashId = this.trash.move(tx, actor, row.workspaceId, { kind: 'attachment', id: attachmentId })
      this.history.record(tx, actor, row.workspaceId, { ...ownerOf(row), kind: 'attachment.deleted', subjectId: attachmentId, meta: { name: row.filename, trashId } })
      return trashId
    })
    await this.activity.emit(row.workspaceId, {
      action: 'attachment.deleted',
      actor: actorRef(actor),
      ...(row.pageId ? { pageId: row.pageId } : {}),
      ...(row.cardId ? { cardId: row.cardId } : {}),
    })
    return trashId
  }

  /**
   * Renames an attachment. Its link stays the same: a text that links it keeps working, and keeps
   * the name it was written with.
   */
  async rename(actor: Actor, attachmentId: string, input: unknown) {
    const { name } = parse(attachmentRenameInput, input)
    const [row] = await this.deps.db.select().from(attachments).where(eq(attachments.id, attachmentId))
    if (!row) throw notFound('Attachment')
    this.access.requireReach(actor, this.deps.db, row, 'Attachment')
    this.access.requireScope(actor, row.pageId ? 'docs:write' : 'tasks:write')
    await this.access.workspace(actor, row.workspaceId)
    const filename = safeFilename(name)
    // Read again where it is written: another rename or move may have come in meanwhile.
    const { renamed, changed } = this.deps.db.transaction((tx) => {
      const now = tx.select().from(attachments).where(eq(attachments.id, attachmentId)).get()
      if (!now) throw notFound('Attachment')
      this.access.requireScope(actor, now.pageId ? 'docs:write' : 'tasks:write')
      this.access.requireReach(actor, tx, now, 'Attachment')
      if (now.filename === filename) return { renamed: now, changed: false }
      const renamed = tx.update(attachments).set({ filename }).where(eq(attachments.id, attachmentId)).returning().get()!
      this.history.record(tx, actor, now.workspaceId, { ...ownerOf(now), kind: 'attachment.name', subjectId: attachmentId, before: now.filename, after: filename, meta: { name: filename } })
      return { renamed, changed: true }
    })
    if (changed)
      await this.activity.emit(renamed.workspaceId, {
        action: 'attachment.renamed',
        actor: actorRef(actor),
        ...(renamed.pageId ? { pageId: renamed.pageId } : {}),
        ...(renamed.cardId ? { cardId: renamed.cardId } : {}),
      })
    return toAttachmentDTO(renamed)
  }

  /**
   * Moves an attachment to another card or page of the same workspace. Agents need write access
   * to both places, and to be allowed to delete and move.
   */
  async move(actor: Actor, attachmentId: string, input: unknown) {
    this.access.requireScope(actor, 'organize')
    const target = parse(attachmentMoveInput, input)
    const [row] = await this.deps.db.select().from(attachments).where(eq(attachments.id, attachmentId))
    if (!row) throw notFound('Attachment')
    this.access.requireReach(actor, this.deps.db, row, 'Attachment')
    this.access.requireScope(actor, row.pageId ? 'docs:write' : 'tasks:write')
    this.access.requireScope(actor, target.pageId ? 'docs:write' : 'tasks:write')
    await this.access.workspace(actor, row.workspaceId)
    const to = target.pageId
      ? this.deps.db.select({ id: pages.id, title: pages.title, workspaceId: pages.workspaceId, projectId: pages.projectId }).from(pages).where(eq(pages.id, target.pageId)).get()
      : this.deps.db.select({ id: cards.id, title: cards.title, workspaceId: cards.workspaceId, boardId: cards.boardId }).from(cards).where(eq(cards.id, target.cardId!)).get()
    if (!to || to.workspaceId !== row.workspaceId) throw notFound(target.pageId ? 'Page' : 'Card')
    this.access.requireReach(actor, this.deps.db, target, target.pageId ? 'Page' : 'Card')
    const before = { cardId: row.cardId, pageId: row.pageId }
    const after = { cardId: target.cardId ?? null, pageId: target.pageId ?? null }
    if (before.cardId === after.cardId && before.pageId === after.pageId) return toAttachmentDTO(row)
    const title = (place: typeof before) =>
      place.pageId
        ? (this.deps.db.select({ title: pages.title }).from(pages).where(eq(pages.id, place.pageId)).get()?.title ?? '')
        : (this.deps.db.select({ title: cards.title }).from(cards).where(eq(cards.id, place.cardId ?? '')).get()?.title ?? '')
    const moved = this.deps.db.transaction((tx) => {
      const moved = tx.update(attachments).set(after).where(eq(attachments.id, attachmentId)).returning().get()!
      // In the history of the place it left and of the one it went to.
      const change = { kind: 'attachment.moved' as const, subjectId: attachmentId, before, after, meta: { name: row.filename, from: title(before), to: title(after) } }
      this.history.record(tx, actor, row.workspaceId, { ...ownerOf(row), ...change })
      this.history.record(tx, actor, row.workspaceId, { ...ownerOf(after), ...change })
      return moved
    })
    for (const place of [row, after]) {
      const event = place.pageId ? { pageId: place.pageId } : { cardId: place.cardId! }
      await this.activity.emit(row.workspaceId, { action: 'attachment.moved', actor: actorRef(actor), ...event })
    }
    return toAttachmentDTO(moved)
  }

  /**
   * Whether an attachment or one in the trash uses a stored file. Both are checked in one
   * statement: a restore moves the file's reference from the trash back to the attachments, and
   * a check in two steps could miss it in both.
   */
  usesFile(storageKey: string) {
    return Boolean(
      this.deps.db.get(sql`SELECT 1 AS used WHERE EXISTS (SELECT 1 FROM attachments WHERE storage_key = ${storageKey})
        OR EXISTS (SELECT 1 FROM trash_rows WHERE storage_key = ${storageKey})`),
    )
  }

  /** Removes stored files that neither an attachment nor one in the trash still uses. */
  async sweepOrphans() {
    return this.deps.storage.sweep(async (key) => this.usesFile(key))
  }
}
