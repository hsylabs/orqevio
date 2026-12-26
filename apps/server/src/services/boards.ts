import { ARCHIVED_PAGE, MAX_COLUMNS, type BoardDTO, type CardSummaryDTO, type ColumnDTO, type ProjectColor } from '@orqevio/shared'
import {
  DEFAULT_COLUMNS,
  DEFAULT_LOCALE,
  isLocale,
  boardCreateInput,
  boardUpdateInput,
  columnCreateInput,
  columnUpdateInput,
  labelCreateInput,
  labelUpdateInput,
} from '@orqevio/shared'
import { and, asc, count, desc, eq, isNotNull, isNull, lt, or } from 'drizzle-orm'
import type { Actor } from '../auth/actor'
import { inGroups } from '../db/groups'
import { inList } from '../db/in-list'
import { boards, cardLabels, cards, columns, labels, projects, users } from '../db/schema'
import { AppError, badRequest, notFound } from '../lib/errors'
import { parse } from '../lib/validate'
import type { Access } from './access'
import type { ActivityService } from './activity'
import type { CardService } from './cards'
import { toLabelDTO } from './cards'
import type { Deps } from './deps'
import type { TrashService } from './trash'
import { evenlySpacedKeys } from '../lib/positions'
import { positionAt } from './ordering'


const toColumnDTO = (c: typeof columns.$inferSelect): ColumnDTO => ({
  id: c.id,
  boardId: c.boardId,
  name: c.name,
  position: c.position,
})

export class BoardService {
  constructor(
    private readonly deps: Deps,
    private readonly access: Access,
    private readonly activity: ActivityService,
    private readonly cards: CardService,
    private readonly trash: TrashService,
  ) {}

  async load(actor: Actor, boardId: string, scope: 'tasks:read' | 'tasks:write' = 'tasks:read') {
    this.access.requireScope(actor, scope)
    const [board] = await this.deps.db.select().from(boards).where(eq(boards.id, boardId))
    if (!board) throw notFound('Board')
    await this.access.project(actor, board.workspaceId, board.projectId, 'Board')
    return board
  }

  private async localeOf(userId: string) {
    const [user] = await this.deps.db.select({ locale: users.locale }).from(users).where(eq(users.id, userId))
    return isLocale(user?.locale) ? user.locale : DEFAULT_LOCALE
  }

  async create(actor: Actor, projectId: string, input: unknown) {
    this.access.requireScope(actor, 'tasks:write')
    const data = parse(boardCreateInput, input)
    const [project] = await this.deps.db.select().from(projects).where(eq(projects.id, projectId))
    if (!project) throw notFound('Project')
    await this.access.project(actor, project.workspaceId, project.id)
    // Default columns are named in the language of whoever the board is for (an agent works for its owner).
    const columnNames = data.columns?.length ? data.columns : DEFAULT_COLUMNS[await this.localeOf(actor.userId)]
    const board = this.deps.db.transaction((tx) => {
      const position = positionAt(tx, boards, eq(boards.projectId, projectId), undefined)
      const b = tx.insert(boards).values({ workspaceId: project.workspaceId, projectId, name: data.name, position }).returning().get()
      const keys = evenlySpacedKeys(columnNames.length)
      const rows = columnNames.map((name, i) => ({ workspaceId: project.workspaceId, boardId: b.id, name, position: keys[i]! }))
      for (const group of inGroups(columns, rows)) tx.insert(columns).values(group).run()
      return b
    })
    await this.activity.record(
      actor,
      board.workspaceId,
      { action: 'board.created', entityType: 'board', entityId: board.id, summary: board.name },
      { boardId: board.id, projectId, structure: true },
    )
    return { id: board.id, projectId, name: board.name, position: board.position, cardCount: 0 }
  }

  async get(actor: Actor, boardId: string): Promise<BoardDTO> {
    const board = await this.load(actor, boardId)
    const db = this.deps.db
    const [[project], columnRows, cardRows, labelRows, archivedRows, labelCardRows] = await Promise.all([
      db.select({ id: projects.id, name: projects.name, color: projects.color }).from(projects).where(eq(projects.id, board.projectId)),
      db.select().from(columns).where(eq(columns.boardId, boardId)).orderBy(asc(columns.position), asc(columns.id)),
      db
        .select()
        .from(cards)
        .where(and(eq(cards.boardId, boardId), isNull(cards.archivedAt)))
        .orderBy(asc(cards.position), asc(cards.id)),
      db.select().from(labels).where(eq(labels.boardId, boardId)).orderBy(asc(labels.createdAt), asc(labels.id)),
      // Archived cards are deleted with their column: the app says how many before deleting one.
      db
        .select({ columnId: cards.columnId, total: count() })
        .from(cards)
        .where(and(eq(cards.boardId, boardId), isNotNull(cards.archivedAt)))
        .groupBy(cards.columnId),
      // Deleting a label takes it off archived cards too: the app counts them all before asking.
      db
        .select({ labelId: cardLabels.labelId, total: count() })
        .from(cardLabels)
        .innerJoin(cards, eq(cards.id, cardLabels.cardId))
        .where(eq(cards.boardId, boardId))
        .groupBy(cardLabels.labelId),
    ])
    const archived = new Map(archivedRows.map((r) => [r.columnId, r.total]))
    return {
      id: board.id,
      projectId: board.projectId,
      workspaceId: board.workspaceId,
      name: board.name,
      project: { id: project!.id, name: project!.name, color: project!.color as ProjectColor },
      columns: columnRows.map((c) => ({ ...toColumnDTO(c), archivedCards: archived.get(c.id) ?? 0 })),
      cards: await this.cards.summarize(cardRows, this.access.projectsOf(actor)),
      labels: labelRows.map(toLabelDTO),
      labelCards: Object.fromEntries(labelCardRows.map((r) => [r.labelId, r.total])),
    }
  }

  /**
   * The archived cards of a board, most recently archived first, a page at a time: after the card
   * `beforeId`, archived at `before`, when given (the last of the page before).
   */
  async archived(actor: Actor, boardId: string, page: { before?: Date; beforeId?: string; limit?: number } = {}): Promise<CardSummaryDTO[]> {
    await this.load(actor, boardId)
    const after =
      page.before && page.beforeId
        ? or(lt(cards.archivedAt, page.before), and(eq(cards.archivedAt, page.before), lt(cards.id, page.beforeId)))
        : page.before
          ? lt(cards.archivedAt, page.before)
          : undefined
    const rows = await this.deps.db
      .select()
      .from(cards)
      .where(and(eq(cards.boardId, boardId), isNotNull(cards.archivedAt), after))
      .orderBy(desc(cards.archivedAt), desc(cards.id))
      .limit(Math.min(Math.max(1, Math.floor(page.limit ?? ARCHIVED_PAGE)), ARCHIVED_PAGE))
    return this.cards.summarize(rows, this.access.projectsOf(actor))
  }

  /**
   * Renames a board, puts it in another place among its project's (`index`), or moves it, with its
   * columns, cards and labels, to another project of its workspace (`projectId`), last there unless
   * `index` says where. Moving it to another project asks agents to be allowed to delete and move.
   */
  async update(actor: Actor, boardId: string, input: unknown) {
    const { name, index, projectId } = parse(boardUpdateInput, input)
    const board = await this.load(actor, boardId, 'tasks:write')
    const to = projectId ?? board.projectId
    const otherProject = to !== board.projectId
    // Sent to the project it is in, with nothing else: nothing changes, and nothing is said.
    if (name === undefined && index === undefined && !otherProject) return
    let projectNames: { from: string; to: string } | undefined
    if (otherProject) {
      this.access.requireScope(actor, 'organize')
      if (!this.access.reaches(actor, to)) throw notFound('Project')
      const found = await this.deps.db.select({ id: projects.id, name: projects.name, workspaceId: projects.workspaceId }).from(projects).where(inList(projects.id, [board.projectId, to]))
      const target = found.find((p) => p.id === to)
      if (!target || target.workspaceId !== board.workspaceId) throw badRequest('The project must belong to the same workspace')
      projectNames = { from: found.find((p) => p.id === board.projectId)?.name ?? '', to: target.name }
    }
    this.deps.db.transaction((tx) => {
      const position = index === undefined && !otherProject ? undefined : positionAt(tx, boards, eq(boards.projectId, to), index, boardId)
      tx.update(boards)
        .set({ ...(name === undefined ? {} : { name }), ...(position === undefined ? {} : { position }), ...(otherProject && { projectId: to }), updatedAt: new Date() })
        .where(eq(boards.id, boardId))
        .run()
    })
    // Moved to another project, or only put in order: said as such, unless it was renamed too.
    const action = name !== undefined ? 'board.updated' : otherProject ? 'board.moved' : 'board.reordered'
    await this.activity.record(
      actor,
      board.workspaceId,
      { action, entityType: 'board', entityId: boardId, summary: name ?? board.name, ...(projectNames && { meta: projectNames }) },
      { boardId, projectId: to, structure: true },
    )
  }

  async remove(actor: Actor, boardId: string) {
    this.access.requireScope(actor, 'organize')
    const board = await this.load(actor, boardId, 'tasks:write')
    const trashId = this.deps.db.transaction((tx) => this.trash.move(tx, actor, board.workspaceId, { kind: 'board', id: boardId }))
    await this.activity.record(
      actor,
      board.workspaceId,
      { action: 'board.deleted', entityType: 'board', entityId: boardId, summary: board.name },
      { boardId, projectId: board.projectId, structure: true },
    )
    return trashId
  }

  // ── Columns ───────────────────────────────────────────────────
  async createColumn(actor: Actor, boardId: string, input: unknown): Promise<ColumnDTO> {
    const data = parse(columnCreateInput, input)
    const board = await this.load(actor, boardId, 'tasks:write')
    // Counted and added in one go: two at once can't both take the last place.
    const column = this.deps.db.transaction((tx) => {
      const { total } = tx.select({ total: count() }).from(columns).where(eq(columns.boardId, boardId)).get()!
      if (total >= MAX_COLUMNS) throw new AppError(400, 'too_many_columns', `A board holds up to ${MAX_COLUMNS} columns`)
      const position = positionAt(tx, columns, eq(columns.boardId, boardId), data.index)
      return tx.insert(columns).values({ workspaceId: board.workspaceId, boardId, name: data.name, position }).returning().get()
    })
    await this.activity.record(
      actor,
      board.workspaceId,
      { action: 'column.created', entityType: 'column', entityId: column!.id, summary: data.name, meta: { board: board.name } },
      { boardId },
    )
    return toColumnDTO(column!)
  }

  async loadColumn(actor: Actor, columnId: string, scope: 'tasks:read' | 'tasks:write' = 'tasks:read') {
    this.access.requireScope(actor, scope)
    const [column] = await this.deps.db.select().from(columns).where(eq(columns.id, columnId))
    if (!column) throw notFound('Column')
    await this.access.board(actor, column.workspaceId, column.boardId, 'Column')
    return column
  }

  async updateColumn(actor: Actor, columnId: string, input: unknown): Promise<ColumnDTO> {
    const data = parse(columnUpdateInput, input)
    const column = await this.loadColumn(actor, columnId, 'tasks:write')
    const patch: Partial<typeof columns.$inferSelect> = {}
    if (data.name !== undefined) patch.name = data.name
    if (data.index !== undefined) {
      patch.position = positionAt(this.deps.db, columns, eq(columns.boardId, column.boardId), data.index, columnId)
    }
    if (Object.keys(patch).length === 0) return toColumnDTO(column)
    const [row] = await this.deps.db.update(columns).set(patch).where(eq(columns.id, columnId)).returning()
    await this.activity.record(
      actor,
      column.workspaceId,
      {
        action: data.index !== undefined && data.name === undefined ? 'column.moved' : 'column.updated',
        entityType: 'column',
        entityId: columnId,
        summary: row!.name,
      },
      { boardId: column.boardId },
    )
    return toColumnDTO(row!)
  }

  async removeColumn(actor: Actor, columnId: string) {
    this.access.requireScope(actor, 'organize')
    const column = await this.loadColumn(actor, columnId, 'tasks:write')
    const [{ total }] = (await this.deps.db.select({ total: count() }).from(cards).where(eq(cards.columnId, columnId))) as [{ total: number }]
    const trashId = this.deps.db.transaction((tx) => this.trash.move(tx, actor, column.workspaceId, { kind: 'column', id: columnId }))
    await this.activity.record(
      actor,
      column.workspaceId,
      { action: 'column.deleted', entityType: 'column', entityId: columnId, summary: column.name, meta: { cards: total } },
      { boardId: column.boardId, structure: total > 0 },
    )
    return trashId
  }

  // ── Labels ────────────────────────────────────────────────────
  async createLabel(actor: Actor, boardId: string, input: unknown) {
    const data = parse(labelCreateInput, input)
    const board = await this.load(actor, boardId, 'tasks:write')
    const [label] = await this.deps.db
      .insert(labels)
      .values({ workspaceId: board.workspaceId, boardId, name: data.name, color: data.color })
      .returning()
    await this.activity.record(
      actor,
      board.workspaceId,
      { action: 'label.created', entityType: 'label', entityId: label!.id, summary: label!.name },
      { boardId },
    )
    return toLabelDTO(label!)
  }

  private async loadLabel(actor: Actor, labelId: string) {
    this.access.requireScope(actor, 'tasks:write')
    const [label] = await this.deps.db.select().from(labels).where(eq(labels.id, labelId))
    if (!label) throw notFound('Label')
    await this.access.board(actor, label.workspaceId, label.boardId, 'Label')
    return label
  }

  async updateLabel(actor: Actor, labelId: string, input: unknown) {
    const data = parse(labelUpdateInput, input)
    const label = await this.loadLabel(actor, labelId)
    // Only what differs is a change: the same name or colour sent again is nothing to write or tell.
    const patch = {
      ...(data.name !== undefined && data.name !== label.name ? { name: data.name } : {}),
      ...(data.color !== undefined && data.color !== label.color ? { color: data.color } : {}),
    }
    if (Object.keys(patch).length === 0) return toLabelDTO(label)
    const [row] = await this.deps.db.update(labels).set(patch).where(eq(labels.id, labelId)).returning()
    await this.activity.record(
      actor,
      label.workspaceId,
      { action: 'label.updated', entityType: 'label', entityId: labelId, summary: row!.name, coalesce: true },
      { boardId: label.boardId },
    )
    return toLabelDTO(row!)
  }

  /** To the trash, taking it off its cards. Agents need to be allowed to delete and move. */
  async removeLabel(actor: Actor, labelId: string) {
    this.access.requireScope(actor, 'organize')
    const label = await this.loadLabel(actor, labelId)
    const trashId = this.deps.db.transaction((tx) => this.trash.move(tx, actor, label.workspaceId, { kind: 'label', id: labelId }))
    await this.activity.record(
      actor,
      label.workspaceId,
      { action: 'label.deleted', entityType: 'label', entityId: labelId, summary: label.name },
      { boardId: label.boardId },
    )
    return trashId
  }
}
