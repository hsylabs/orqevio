import type { HomeDTO, OverviewDTO, ProjectColor, WorkspaceDTO } from '@orqevio/shared'
import { projectCreateInput, projectUpdateInput, workspaceInput } from '@orqevio/shared'
import { and, asc, count, desc, eq, isNotNull, isNull, lte, sql } from 'drizzle-orm'
import type { Actor } from '../auth/actor'
import { actorRef, hasScope } from '../auth/actor'
import { inList } from '../db/in-list'
import { apiTokens, boards, cards, columns, pages, projects, workspaceMembers, workspaces } from '../db/schema'
import { forbidden, notFound } from '../lib/errors'
import { parse } from '../lib/validate'
import type { Access } from './access'
import type { ActivityService } from './activity'
import type { CardService } from './cards'
import type { Deps } from './deps'
import type { TrashService } from './trash'
import { positionAt } from './ordering'
import { deletePageTrees } from './pages'

const toWorkspaceDTO = (w: typeof workspaces.$inferSelect, role: 'owner' | 'editor'): WorkspaceDTO => ({
  id: w.id,
  name: w.name,
  role,
  createdAt: w.createdAt.toISOString(),
})

export const toProjectDTO = (p: typeof projects.$inferSelect) => ({
  id: p.id,
  workspaceId: p.workspaceId,
  name: p.name,
  color: p.color as ProjectColor,
  description: p.description,
  documentation: p.documentation,
  position: p.position,
  createdAt: p.createdAt.toISOString(),
  updatedAt: p.updatedAt.toISOString(),
})

export class WorkspaceService {
  constructor(
    private readonly deps: Deps,
    private readonly access: Access,
    private readonly activity: ActivityService,
    private readonly cards: CardService,
    private readonly trash: TrashService,
  ) {}

  async list(actor: Actor): Promise<WorkspaceDTO[]> {
    const rows = await this.deps.db
      .select({ w: workspaces, role: workspaceMembers.role })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(
        and(
          eq(workspaceMembers.userId, actor.userId),
          actor.kind === 'agent' ? eq(workspaces.id, actor.workspaceId) : undefined,
        ),
      )
      .orderBy(asc(workspaces.createdAt))
    return rows.map((r) => toWorkspaceDTO(r.w, r.role))
  }

  async create(actor: Actor, input: unknown): Promise<WorkspaceDTO> {
    this.access.requireUser(actor)
    const { name } = parse(workspaceInput, input)
    return this.deps.db.transaction((tx) => {
      const w = tx.insert(workspaces).values({ name }).returning().get()
      tx.insert(workspaceMembers).values({ workspaceId: w.id, userId: actor.userId, role: 'owner' }).run()
      return toWorkspaceDTO(w, 'owner')
    })
  }

  async update(actor: Actor, workspaceId: string, input: unknown): Promise<WorkspaceDTO> {
    this.access.requireUser(actor)
    const role = await this.access.workspace(actor, workspaceId)
    const { name } = parse(workspaceInput, input)
    const [w] = await this.deps.db
      .update(workspaces)
      .set({ name, updatedAt: new Date() })
      .where(eq(workspaces.id, workspaceId))
      .returning()
    await this.activity.emit(workspaceId, { action: 'workspace.updated', actor: actorRef(actor), structure: true })
    return toWorkspaceDTO(w!, role)
  }

  async remove(actor: Actor, workspaceId: string) {
    this.access.requireUser(actor)
    const role = await this.access.workspace(actor, workspaceId)
    if (role !== 'owner') throw forbidden('Only the owner can delete this workspace')
    const [{ total }] = (await this.deps.db
      .select({ total: count() })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.userId, actor.userId))) as [{ total: number }]
    if (total <= 1) throw forbidden('You need at least one workspace', 'last_workspace')
    this.deps.db.transaction((tx) => {
      deletePageTrees(tx, sql`${pages.workspaceId} = ${workspaceId} AND ${pages.parentId} IS NULL`)
      tx.delete(workspaces).where(eq(workspaces.id, workspaceId)).run()
    })
    await this.deps.storage.deleteWorkspace(workspaceId)
  }

  /** Sidebar tree: projects with their boards and page outline, filtered by scope. */
  async overview(actor: Actor, workspaceId: string): Promise<OverviewDTO> {
    const role = await this.access.workspace(actor, workspaceId)
    const db = this.deps.db
    const [w] = await db.select().from(workspaces).where(eq(workspaces.id, workspaceId))
    if (!w) throw notFound('Workspace')
    const reach = this.access.projectsOf(actor)
    const projectRows = await db
      .select()
      .from(projects)
      .where(and(eq(projects.workspaceId, workspaceId), reach ? inList(projects.id, reach) : undefined))
      .orderBy(asc(projects.position), asc(projects.id))

    const canTasks = hasScope(actor, 'tasks:read')
    const canDocs = hasScope(actor, 'docs:read')

    // Open (not archived) cards per board, counted apart: a correlated subquery in
    // sql`` loses the table names, so its "id" would mean cards.id, not boards.id.
    const openCards = canTasks
      ? new Map(
          (
            await db
              .select({ boardId: cards.boardId, total: count() })
              .from(cards)
              .innerJoin(boards, eq(boards.id, cards.boardId))
              .where(and(eq(boards.workspaceId, workspaceId), isNull(cards.archivedAt)))
              .groupBy(cards.boardId)
          ).map((row) => [row.boardId, row.total]),
        )
      : new Map<string, number>()
    const boardRows = canTasks
      ? (
          await db
            .select({ id: boards.id, projectId: boards.projectId, name: boards.name, position: boards.position })
            .from(boards)
            .where(eq(boards.workspaceId, workspaceId))
            .orderBy(asc(boards.position), asc(boards.id))
        ).map((b) => ({ ...b, cardCount: openCards.get(b.id) ?? 0 }))
      : []
    const pageRows = canDocs
      ? await db
          .select({
            id: pages.id,
            projectId: pages.projectId,
            parentId: pages.parentId,
            title: pages.title,
            icon: pages.icon,
            position: pages.position,
            updatedAt: pages.updatedAt,
          })
          .from(pages)
          .where(eq(pages.workspaceId, workspaceId))
          .orderBy(asc(pages.position), asc(pages.id))
      : []

    return {
      workspace: toWorkspaceDTO(w, role),
      projects: projectRows.map((p) => ({
        ...toProjectDTO(p),
        boards: boardRows.filter((b) => b.projectId === p.id),
        pages: pageRows
          .filter((pg) => pg.projectId === p.id)
          .map((pg) => ({ ...pg, updatedAt: pg.updatedAt.toISOString() })),
      })),
    }
  }

  async home(actor: Actor, workspaceId: string): Promise<HomeDTO> {
    await this.access.workspace(actor, workspaceId)
    this.access.requireUser(actor)
    const db = this.deps.db
    const horizon = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    const dueRows = await db
      .select({ card: cards, boardName: boards.name, columnName: columns.name, projectId: projects.id, projectName: projects.name })
      .from(cards)
      .innerJoin(boards, eq(boards.id, cards.boardId))
      .innerJoin(columns, eq(columns.id, cards.columnId))
      .innerJoin(projects, eq(projects.id, boards.projectId))
      // A card ticked off is not due any more.
      .where(and(eq(cards.workspaceId, workspaceId), isNull(cards.archivedAt), eq(cards.completed, false), isNotNull(cards.dueAt), lte(cards.dueAt, horizon)))
      .orderBy(asc(cards.dueAt))
      .limit(12)
    const summaries = await this.cards.summarize(dueRows.map((r) => r.card))
    const recent = await db
      .select({
        id: pages.id,
        projectId: pages.projectId,
        parentId: pages.parentId,
        title: pages.title,
        icon: pages.icon,
        position: pages.position,
        updatedAt: pages.updatedAt,
        projectName: projects.name,
      })
      .from(pages)
      .innerJoin(projects, eq(projects.id, pages.projectId))
      .where(eq(pages.workspaceId, workspaceId))
      .orderBy(desc(pages.updatedAt))
      .limit(6)
    return {
      dueCards: dueRows.map((r, i) => ({
        ...summaries[i]!,
        boardName: r.boardName,
        columnName: r.columnName,
        projectId: r.projectId,
        projectName: r.projectName,
      })),
      recentPages: recent.map((p) => ({ ...p, updatedAt: p.updatedAt.toISOString() })),
      activity: await this.activity.list(workspaceId, { limit: 12 }),
    }
  }

  // ── Projects ──────────────────────────────────────────────────
  async getProject(actor: Actor, projectId: string) {
    const [p] = await this.deps.db.select().from(projects).where(eq(projects.id, projectId))
    if (!p) throw notFound('Project')
    await this.access.project(actor, p.workspaceId, p.id)
    return p
  }

  /** People, and agents allowed to write tasks or documents: a project holds both. Only people rename or delete one. */
  async createProject(actor: Actor, workspaceId: string, input: unknown) {
    this.access.requireAnyScope(actor, ['tasks:write', 'docs:write'])
    await this.access.workspace(actor, workspaceId)
    this.access.requireProjectCreation(actor)
    const data = parse(projectCreateInput, input)
    const project = this.deps.db.transaction((tx) => {
      const position = positionAt(tx, projects, eq(projects.workspaceId, workspaceId), undefined)
      const row = tx
        .insert(projects)
        .values({ workspaceId, name: data.name, color: data.color, description: data.description ?? null, documentation: data.documentation ?? false, position })
        .returning()
        .get()
      // An agent limited to some projects reaches the one it has just made too.
      if (actor.kind === 'agent' && actor.projects) {
        const grant = tx.select({ projectIds: apiTokens.projectIds }).from(apiTokens).where(eq(apiTokens.id, actor.tokenId)).get()
        if (grant?.projectIds) tx.update(apiTokens).set({ projectIds: [...grant.projectIds, row.id] }).where(eq(apiTokens.id, actor.tokenId)).run()
      }
      return row
    })
    if (actor.kind === 'agent') actor.projects?.add(project.id)
    await this.activity.record(
      actor,
      workspaceId,
      { action: 'project.created', entityType: 'project', entityId: project.id, summary: project.name },
      { projectId: project.id, structure: true },
    )
    return toProjectDTO(project)
  }

  async updateProject(actor: Actor, projectId: string, input: unknown) {
    this.access.requireUser(actor)
    const current = await this.getProject(actor, projectId)
    const { index, ...data } = parse(projectUpdateInput, input)
    const p = this.deps.db.transaction((tx) => {
      const position = index === undefined ? undefined : positionAt(tx, projects, eq(projects.workspaceId, current.workspaceId), index, projectId)
      return tx
        .update(projects)
        .set({ ...data, ...(position === undefined ? {} : { position }), updatedAt: new Date() })
        .where(eq(projects.id, projectId))
        .returning()
        .get()!
    })
    // Only put in another place, it says so; any other change is an update.
    const moved = index !== undefined && Object.keys(data).length === 0
    await this.activity.record(
      actor,
      current.workspaceId,
      { action: moved ? 'project.reordered' : 'project.updated', entityType: 'project', entityId: projectId, summary: p.name },
      { projectId, structure: true },
    )
    return toProjectDTO(p)
  }

  /** To the trash, with its boards and pages: agents need write access to both, and to be allowed to delete and move. */
  async removeProject(actor: Actor, projectId: string) {
    this.access.requireScope(actor, 'organize')
    this.access.requireScope(actor, 'tasks:write')
    this.access.requireScope(actor, 'docs:write')
    const current = await this.getProject(actor, projectId)
    const trashId = this.deps.db.transaction((tx) => this.trash.move(tx, actor, current.workspaceId, { kind: 'project', id: projectId }))
    await this.activity.record(
      actor,
      current.workspaceId,
      { action: 'project.deleted', entityType: 'project', entityId: projectId, summary: current.name },
      { projectId, structure: true },
    )
    return trashId
  }
}
