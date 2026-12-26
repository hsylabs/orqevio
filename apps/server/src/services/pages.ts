import type { ActorRef, LinkedCardDTO, PageDTO, PageNodeDTO, ProjectColor } from '@orqevio/shared'
import { MAX_MARKDOWN, characters, extractReferences, pageCreateInput, pageMoveInput, pageUpdateInput } from '@orqevio/shared'
import { type SQL, and, asc, eq, isNull, sql } from 'drizzle-orm'
import type { Actor } from '../auth/actor'
import { hasScope } from '../auth/actor'
import type { DbOrTx } from '../db/client'
import { inGroups } from '../db/groups'
import { inList } from '../db/in-list'
import { apiTokens, attachments, boards, cardPageLinks, cards, columns, pages, projects, users } from '../db/schema'
import { AppError, badRequest, conflict, notFound } from '../lib/errors'
import { parse } from '../lib/validate'
import type { Access } from './access'
import type { ActivityService } from './activity'
import { toAttachmentDTO } from './attachments'
import type { Deps } from './deps'
import type { HistoryService } from './history'
import type { TrashService } from './trash'
import { positionAt } from './ordering'

/** Far deeper than any real tree; only there so a corrupted, circular tree cannot loop forever. */
export const MAX_TREE_DEPTH = 100_000

/** `WITH RECURSIVE tree(id, depth)`: the pages matching `roots` (depth 0) and every page under them. */
export const pageTree = (roots: SQL) => sql`WITH RECURSIVE tree(id, depth) AS (
    SELECT id, 0 FROM pages WHERE ${roots}
    UNION ALL SELECT p.id, t.depth + 1 FROM pages p JOIN tree t ON p.parent_id = t.id WHERE t.depth < ${MAX_TREE_DEPTH}
  )`

/**
 * Deletes the pages matching `roots` with everything under them, deepest pages first.
 * Deleting a page with subpages leaves them to ON DELETE CASCADE, one nested trigger per
 * level, and the SQLite of a Cloudflare Durable Object allows only a few: a tree ten
 * levels deep could not be deleted there. Leaves first, no page delete cascades to another.
 * Run it inside a transaction, so a tree is deleted whole or not at all.
 */
export function deletePageTrees(db: DbOrTx, roots: SQL) {
  const tree = pageTree(roots)
  const deepest = db.get<{ depth: number | null }>(sql`${tree} SELECT max(depth) AS depth FROM tree`)?.depth ?? null
  if (deepest === null) return
  for (let depth = deepest; depth >= 0; depth--) {
    db.run(sql`${tree} DELETE FROM pages WHERE id IN (SELECT id FROM tree WHERE depth = ${depth})`)
  }
}

type PageRow = typeof pages.$inferSelect

const toNode = (p: Pick<PageRow, 'id' | 'projectId' | 'parentId' | 'title' | 'icon' | 'position' | 'updatedAt'>): PageNodeDTO => ({
  id: p.id,
  projectId: p.projectId,
  parentId: p.parentId,
  title: p.title,
  icon: p.icon,
  position: p.position,
  updatedAt: p.updatedAt.toISOString(),
})

/** A page and every page below it, by id. */
const familyOf = (db: DbOrTx, pageId: string) =>
  db
    .all<{ id: string }>(sql`
      WITH RECURSIVE sub AS (
        SELECT id FROM pages WHERE id = ${pageId}
        UNION ALL SELECT p.id FROM pages p JOIN sub s ON p.parent_id = s.id
      ) SELECT id FROM sub`)
    .map((r) => r.id)

const siblingsOf = (projectId: string, parentId: string | null) =>
  and(eq(pages.projectId, projectId), parentId ? eq(pages.parentId, parentId) : isNull(pages.parentId))

/** Appending would make the page longer than a page can be. */
const pageTooLong = (current: number, length: number) =>
  new AppError(
    413,
    'page_too_long',
    `Appending this would make the page ${length} characters long, over the limit of ${MAX_MARKDOWN}. ` +
      `It has ${current} now, so at most ${Math.max(0, MAX_MARKDOWN - current - 2)} more fit: shorten what you add, or put it in a new page.`,
    { length, max: MAX_MARKDOWN },
  )

export class PageService {
  constructor(
    private readonly deps: Deps,
    private readonly access: Access,
    private readonly activity: ActivityService,
    private readonly trash: TrashService,
    private readonly history: HistoryService,
  ) {}

  async load(actor: Actor, pageId: string, scope: 'docs:read' | 'docs:write' = 'docs:read', db: DbOrTx = this.deps.db) {
    this.access.requireScope(actor, scope)
    const [page] = await db.select().from(pages).where(eq(pages.id, pageId))
    if (!page) throw notFound('Page')
    await this.access.project(actor, page.workspaceId, page.projectId, 'Page')
    return page
  }

  async tree(actor: Actor, projectId: string): Promise<PageNodeDTO[]> {
    this.access.requireScope(actor, 'docs:read')
    const project = await this.project(actor, projectId)
    const rows = await this.deps.db
      .select()
      .from(pages)
      .where(eq(pages.projectId, project.id))
      .orderBy(asc(pages.position), asc(pages.id))
    return rows.map(toNode)
  }

  private async project(actor: Actor, projectId: string) {
    const [project] = await this.deps.db.select().from(projects).where(eq(projects.id, projectId))
    if (!project) throw notFound('Project')
    await this.access.project(actor, project.workspaceId, project.id)
    return project
  }

  async create(actor: Actor, projectId: string, input: unknown): Promise<PageNodeDTO> {
    this.access.requireScope(actor, 'docs:write')
    const data = parse(pageCreateInput, input)
    const project = await this.project(actor, projectId)
    if (data.parentId) {
      const parent = await this.load(actor, data.parentId)
      if (parent.projectId !== projectId) throw badRequest('The parent page belongs to another project')
    }
    const page = this.deps.db.transaction((tx) => {
      // Its parent as it is now: moved to another project meanwhile, it is refused there too.
      if (data.parentId && tx.select({ projectId: pages.projectId }).from(pages).where(eq(pages.id, data.parentId)).get()?.projectId !== projectId)
        throw badRequest('The parent page belongs to another project')
      const position = positionAt(tx, pages, siblingsOf(projectId, data.parentId ?? null), undefined)
      const row = tx
        .insert(pages)
        .values({
          workspaceId: project.workspaceId,
          projectId,
          parentId: data.parentId ?? null,
          title: data.title,
          icon: data.icon ?? null,
          content: data.content,
          position,
          createdByUserId: actor.userId,
          createdByTokenId: actor.kind === 'agent' ? actor.tokenId : null,
          updatedByUserId: actor.userId,
          updatedByTokenId: actor.kind === 'agent' ? actor.tokenId : null,
        })
        .returning()
        .get()
      if (data.content) this.syncMentions(tx, actor, row)
      this.history.record(tx, actor, row.workspaceId, { entityType: 'page', entityId: row.id, kind: 'page.created', meta: { title: row.title } })
      // A page made with content starts its history with that version.
      if (data.content) this.history.record(tx, actor, row.workspaceId, { entityType: 'page', entityId: row.id, kind: 'page.content', before: '', after: row.content })
      return row
    })
    await this.activity.record(
      actor,
      page.workspaceId,
      { action: 'page.created', entityType: 'page', entityId: page.id, summary: page.title },
      { pageId: page.id, projectId, version: page.version, structure: true },
    )
    return toNode(page)
  }

  async get(actor: Actor, pageId: string): Promise<PageDTO> {
    const page = await this.load(actor, pageId)
    const db = this.deps.db
    const reach = this.access.projectsOf(actor)
    const [[project], children, linkRows, files, updatedBy, breadcrumbs] = await Promise.all([
      db.select({ id: projects.id, name: projects.name, color: projects.color }).from(projects).where(eq(projects.id, page.projectId)),
      db.select().from(pages).where(eq(pages.parentId, pageId)).orderBy(asc(pages.position), asc(pages.id)),
      hasScope(actor, 'tasks:read')
        ? db
            .select({
              id: cards.id,
              title: cards.title,
              boardId: cards.boardId,
              boardName: boards.name,
              columnName: columns.name,
              dueAt: cards.dueAt,
              completed: cards.completed,
              archivedAt: cards.archivedAt,
              source: cardPageLinks.source,
            })
            .from(cardPageLinks)
            .innerJoin(cards, eq(cards.id, cardPageLinks.cardId))
            .innerJoin(boards, eq(boards.id, cards.boardId))
            .innerJoin(columns, eq(columns.id, cards.columnId))
            // Cards of projects the agent is not let into are not told.
            .where(and(eq(cardPageLinks.pageId, pageId), reach ? inList(boards.projectId, reach) : undefined))
            .orderBy(asc(cardPageLinks.createdAt))
        : [],
      db.select().from(attachments).where(eq(attachments.pageId, pageId)).orderBy(asc(attachments.createdAt)),
      this.updatedBy(page),
      this.breadcrumbs(page),
    ])
    const linked = new Map<string, LinkedCardDTO>()
    for (const r of linkRows) {
      const existing = linked.get(r.id)
      if (existing) existing.sources.push(r.source)
      else
        linked.set(r.id, {
          id: r.id,
          title: r.title,
          boardId: r.boardId,
          boardName: r.boardName,
          columnName: r.columnName,
          dueAt: r.dueAt?.toISOString() ?? null,
          completed: r.completed,
          archived: r.archivedAt !== null,
          sources: [r.source],
        })
    }
    return {
      id: page.id,
      projectId: page.projectId,
      workspaceId: page.workspaceId,
      parentId: page.parentId,
      title: page.title,
      icon: page.icon,
      content: page.content,
      version: page.version,
      createdAt: page.createdAt.toISOString(),
      updatedAt: page.updatedAt.toISOString(),
      updatedBy,
      project: { id: project!.id, name: project!.name, color: project!.color as ProjectColor },
      breadcrumbs,
      children: children.map(toNode),
      cards: [...linked.values()],
      attachments: files.map(toAttachmentDTO),
    }
  }

  private async updatedBy(page: PageRow): Promise<ActorRef | null> {
    if (page.updatedByTokenId) {
      const [t] = await this.deps.db.select({ id: apiTokens.id, name: apiTokens.name }).from(apiTokens).where(eq(apiTokens.id, page.updatedByTokenId))
      return t ? { kind: 'agent', id: t.id, name: t.name } : null
    }
    if (page.updatedByUserId) {
      const [u] = await this.deps.db.select({ id: users.id, name: users.name }).from(users).where(eq(users.id, page.updatedByUserId))
      return u ? { kind: 'user', id: u.id, name: u.name } : null
    }
    return null
  }

  /** Every page above it, the top one first, however deep it is. */
  private async breadcrumbs(page: PageRow) {
    if (!page.parentId) return []
    const rows = this.deps.db.all<{ id: string; title: string; icon: string | null; depth: number }>(sql`
      WITH RECURSIVE chain AS (
        SELECT id, parent_id, title, icon, 1 AS depth FROM pages WHERE id = ${page.parentId}
        UNION ALL
        SELECT p.id, p.parent_id, p.title, p.icon, c.depth + 1 FROM pages p JOIN chain c ON p.id = c.parent_id WHERE c.depth < ${MAX_TREE_DEPTH}
      )
      SELECT id, title, icon, depth FROM chain ORDER BY depth DESC`)
    return rows.map((r) => ({ id: r.id, title: r.title, icon: r.icon }))
  }

  /**
   * Updates a page. Replacing the content requires `baseVersion`; appending
   * to the end does not, as it never loses what is there.
   */
  async update(actor: Actor, pageId: string, input: unknown, opts: { append?: boolean } = {}) {
    const data = parse(pageUpdateInput, input)
    const current = await this.load(actor, pageId, 'docs:write')
    if (data.content !== undefined && data.baseVersion === undefined && !opts.append) {
      throw badRequest('baseVersion is required when updating content')
    }
    const page = this.deps.db.transaction((tx) => {
      const prev = tx.select({ title: pages.title, icon: pages.icon, content: pages.content }).from(pages).where(eq(pages.id, pageId)).get()
      if (!prev) throw notFound('Page')
      // `version` tracks the body only, so renaming a page never conflicts with someone editing it.
      const patch: Record<string, unknown> = {
        updatedAt: new Date(),
        updatedByUserId: actor.userId,
        updatedByTokenId: actor.kind === 'agent' ? actor.tokenId : null,
      }
      if (data.content !== undefined) patch.version = sql`${pages.version} + 1`
      if (data.title !== undefined) patch.title = data.title
      if (data.icon !== undefined) patch.icon = data.icon
      if (data.content !== undefined) {
        // Each part fits, but together they may not: a page too long to save again from the editor.
        // Counted as the schemas count, so an emoji is one character here too.
        const length = opts.append && prev.content !== '' ? characters(prev.content) + 2 + characters(data.content) : 0
        if (length > MAX_MARKDOWN) throw pageTooLong(characters(prev.content), length)
        patch.content = opts.append
          ? sql`CASE WHEN ${pages.content} = '' THEN ${data.content} ELSE ${pages.content} || ${'\n\n'} || ${data.content} END`
          : data.content
      }
      const guard =
        data.baseVersion !== undefined ? and(eq(pages.id, pageId), eq(pages.version, data.baseVersion)) : eq(pages.id, pageId)
      const row = tx.update(pages).set(patch).where(guard).returning().get()
      if (!row) {
        const latest = tx.select({ version: pages.version }).from(pages).where(eq(pages.id, pageId)).get()
        throw conflict('This page was modified since you loaded it', { currentVersion: latest?.version ?? null })
      }
      if (data.content !== undefined) this.syncMentions(tx, actor, row)
      const change = (kind: 'page.title' | 'page.icon' | 'page.content', before: string | null, after: string | null) =>
        this.history.record(tx, actor, row.workspaceId, { entityType: 'page', entityId: pageId, kind, before, after })
      if (data.title !== undefined) change('page.title', prev.title, row.title)
      if (data.icon !== undefined) change('page.icon', prev.icon, row.icon)
      if (data.content !== undefined) change('page.content', prev.content, row.content)
      return row
    })
    const structural = (data.title !== undefined && data.title !== current.title) || (data.icon !== undefined && data.icon !== current.icon)
    await this.activity.record(
      actor,
      page.workspaceId,
      { action: 'page.updated', entityType: 'page', entityId: pageId, summary: page.title, coalesce: true },
      { pageId, projectId: page.projectId, version: page.version, structure: structural },
    )
    return { id: page.id, version: page.version, title: page.title, icon: page.icon, updatedAt: page.updatedAt.toISOString() }
  }

  /**
   * Puts a page, with its subpages, under another page or at the top of its project; or, with
   * `projectId`, of another project of its workspace, where its subpages go with it. Moving it to
   * another project asks agents to be allowed to delete and move.
   */
  async move(actor: Actor, pageId: string, input: unknown) {
    const { parentId, index, projectId } = parse(pageMoveInput, input)
    const page = await this.load(actor, pageId, 'docs:write')
    const to = projectId ?? page.projectId
    const otherProject = to !== page.projectId
    // The page and all below it: none of them can be its new parent, and they all go together.
    const family = familyOf(this.deps.db, pageId)
    if (parentId) {
      const parent = await this.load(actor, parentId)
      if (parent.projectId !== to) throw badRequest(projectId ? 'The parent page belongs to another project' : 'The parent page is in another project: send its projectId to move the page there')
      if (family.includes(parentId)) throw badRequest('A page cannot be moved inside itself')
    }
    let projectNames: { from: string; to: string } | undefined
    if (otherProject) {
      this.access.requireScope(actor, 'organize')
      if (!this.access.reaches(actor, to)) throw notFound('Project')
      const found = await this.deps.db.select({ id: projects.id, name: projects.name, workspaceId: projects.workspaceId }).from(projects).where(inList(projects.id, [page.projectId, to]))
      const target = found.find((p) => p.id === to)
      if (!target || target.workspaceId !== page.workspaceId) throw badRequest('The project must belong to the same workspace')
      projectNames = { from: found.find((p) => p.id === page.projectId)?.name ?? '', to: target.name }
    }
    this.deps.db.transaction((tx) => {
      // Read again with the move: moved to another project meanwhile (it or a page above it), it is
      // not moved from where it was; a subpage added or moved under it meanwhile goes with it too.
      const prev = tx.select({ parentId: pages.parentId, projectId: pages.projectId }).from(pages).where(eq(pages.id, pageId)).get()
      if (!prev || prev.projectId !== page.projectId) throw conflict('The page was moved to another project meanwhile: try again')
      const moving = familyOf(tx, pageId)
      if (parentId && moving.includes(parentId)) throw badRequest('A page cannot be moved inside itself')
      // Its new parent, as it is now: still there, and still in that project.
      if (parentId && tx.select({ projectId: pages.projectId }).from(pages).where(eq(pages.id, parentId)).get()?.projectId !== to) throw badRequest('The parent page belongs to another project')
      const position = positionAt(tx, pages, siblingsOf(to, parentId), index, pageId)
      tx.update(pages).set({ parentId, position }).where(eq(pages.id, pageId)).run()
      if (otherProject) tx.update(pages).set({ projectId: to }).where(inList(pages.id, moving)).run()
      if (prev.parentId === parentId && !otherProject) return
      // Where it hung from, by name, as it was then: null is the top of the project. In another
      // project, which one too.
      const title = (id: string | null) => (id ? (tx.select({ title: pages.title }).from(pages).where(eq(pages.id, id)).get()?.title ?? '') : null)
      this.history.record(tx, actor, page.workspaceId, {
        entityType: 'page',
        entityId: pageId,
        kind: 'page.moved',
        before: { projectId: page.projectId, parentId: prev.parentId },
        after: { projectId: to, parentId },
        meta: { from: title(prev.parentId), to: title(parentId), ...(projectNames && { fromProject: projectNames.from, toProject: projectNames.to }) },
      })
    })
    await this.activity.record(
      actor,
      page.workspaceId,
      { action: 'page.moved', entityType: 'page', entityId: pageId, summary: page.title, ...(projectNames && { meta: projectNames }) },
      { pageId, projectId: to, structure: true },
    )
  }

  async remove(actor: Actor, pageId: string) {
    this.access.requireScope(actor, 'organize')
    const page = await this.load(actor, pageId, 'docs:write')
    const trashId = this.deps.db.transaction((tx) => {
      const trashId = this.trash.move(tx, actor, page.workspaceId, { kind: 'page', id: pageId })
      this.history.record(tx, actor, page.workspaceId, { entityType: 'page', entityId: pageId, kind: 'page.deleted', meta: { trashId } })
      return trashId
    })
    await this.activity.record(
      actor,
      page.workspaceId,
      { action: 'page.deleted', entityType: 'page', entityId: pageId, summary: page.title },
      { pageId, projectId: page.projectId, structure: true },
    )
    return trashId
  }

  /** Keeps `mention` links in sync with the card references found in the page body. Runs inside the save transaction. */
  private syncMentions(db: DbOrTx, actor: Actor, page: PageRow) {
    const { cards: referenced } = extractReferences(page.content)
    const mentions = and(eq(cardPageLinks.pageId, page.id), eq(cardPageLinks.source, 'mention'))
    const reach = this.access.projectsOf(actor)
    // An agent limited to some projects links no card outside them; a link already there stays.
    const kept = new Set(reach ? db.select({ cardId: cardPageLinks.cardId }).from(cardPageLinks).where(mentions).all().map((l) => l.cardId) : [])
    db.delete(cardPageLinks).where(mentions).run()
    if (referenced.length === 0) return
    const valid = db
      .select({ id: cards.id, projectId: boards.projectId })
      .from(cards)
      .innerJoin(boards, eq(boards.id, cards.boardId))
      .where(and(inList(cards.id, referenced.slice(0, 200)), eq(cards.workspaceId, page.workspaceId)))
      .all()
      .filter((c) => this.access.reaches(actor, c.projectId) || kept.has(c.id))
    if (valid.length === 0) return
    const links = valid.map((c) => ({ cardId: c.id, pageId: page.id, workspaceId: page.workspaceId, source: 'mention' as const }))
    for (const group of inGroups(cardPageLinks, links)) db.insert(cardPageLinks).values(group).onConflictDoNothing().run()
  }
}
