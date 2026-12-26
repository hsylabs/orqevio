import type { Scope } from '@orqevio/shared'
import { and, eq } from 'drizzle-orm'
import type { Actor } from '../auth/actor'
import { hasScope } from '../auth/actor'
import { boards, cards, pages, workspaceMembers } from '../db/schema'
import type { DbOrTx } from '../db/client'
import { forbidden, notFound } from '../lib/errors'
import type { Deps } from './deps'

const SCOPE_LABEL: Record<Scope, string> = {
  'tasks:read': 'read tasks',
  'tasks:write': 'modify tasks',
  'docs:read': 'read documents',
  'docs:write': 'modify documents',
  organize: 'delete things (to the trash, from where a person can bring them back) or move them to another project, board, card or page',
}

/** Central authorisation checks used by every service. */
export class Access {
  constructor(private readonly deps: Deps) {}

  requireScope(actor: Actor, scope: Scope) {
    if (!hasScope(actor, scope)) {
      throw forbidden(`This agent token is not allowed to ${SCOPE_LABEL[scope]} (missing "${scope}").`, 'missing_scope')
    }
  }

  requireAnyScope(actor: Actor, scopes: Scope[]) {
    if (!scopes.some((s) => hasScope(actor, s))) this.requireScope(actor, scopes[0]!)
  }

  requireUser(actor: Actor): asserts actor is Extract<Actor, { kind: 'user' }> {
    if (actor.kind !== 'user') throw forbidden('This action is only available from the Orqevio app.', 'session_required')
  }

  /** Throws 404 when the actor cannot reach the workspace. Returns the member role. */
  async workspace(actor: Actor, workspaceId: string): Promise<'owner' | 'editor'> {
    if (actor.kind === 'agent' && actor.workspaceId !== workspaceId) throw notFound('Workspace')
    const [member] = await this.deps.db
      .select({ role: workspaceMembers.role })
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, actor.userId)))
      .limit(1)
    if (!member) throw notFound('Workspace')
    return member.role
  }

  /** The only projects the actor reaches, or null when it is all of them, as for people. */
  projectsOf(actor: Actor): string[] | null {
    return actor.kind === 'agent' && actor.projects ? [...actor.projects] : null
  }

  reaches(actor: Actor, projectId: string) {
    return actor.kind === 'user' || !actor.projects || actor.projects.has(projectId)
  }

  /**
   * As `workspace`, for something of one project. An agent that is not let into the project is told
   * `what` is not found, as for something that is not there.
   */
  async project(actor: Actor, workspaceId: string, projectId: string, what = 'Project') {
    const role = await this.workspace(actor, workspaceId)
    if (!this.reaches(actor, projectId)) throw notFound(what)
    return role
  }

  /** As `project`, for something of a board. */
  async board(actor: Actor, workspaceId: string, boardId: string, what: string) {
    const role = await this.workspace(actor, workspaceId)
    if (actor.kind === 'agent' && actor.projects) {
      const [board] = await this.deps.db.select({ projectId: boards.projectId }).from(boards).where(eq(boards.id, boardId))
      if (!board || !actor.projects.has(board.projectId)) throw notFound(what)
    }
    return role
  }

  /** The project check alone, for what a card or a page holds: usable inside a transaction. */
  requireReach(actor: Actor, db: DbOrTx, place: { pageId?: string | null; cardId?: string | null }, what: string) {
    if (actor.kind !== 'agent' || !actor.projects) return
    const found = place.pageId
      ? db.select({ projectId: pages.projectId }).from(pages).where(eq(pages.id, place.pageId)).get()
      : db.select({ projectId: boards.projectId }).from(cards).innerJoin(boards, eq(boards.id, cards.boardId)).where(eq(cards.id, place.cardId!)).get()
    if (!found || !actor.projects.has(found.projectId)) throw notFound(what)
  }

  requireProjectCreation(actor: Actor) {
    if (actor.kind === 'agent' && !actor.createProjects) throw forbidden('This agent token is not allowed to create projects.', 'project_creation_off')
  }
}
