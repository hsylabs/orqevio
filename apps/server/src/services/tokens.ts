import type { CreatedTokenDTO, Scope, TokenDTO } from '@orqevio/shared'
import { SCOPES, tokenCreateInput, tokenUpdateInput } from '@orqevio/shared'
import { and, desc, eq, gt, isNull, or } from 'drizzle-orm'
import type { Actor, AgentActor } from '../auth/actor'
import { randomToken, sha256 } from '../auth/crypto'
import { inList } from '../db/in-list'
import { apiTokens, projects, workspaceMembers, workspaces } from '../db/schema'
import { badRequest, notFound } from '../lib/errors'
import { parse } from '../lib/validate'
import type { Access } from './access'
import type { Deps } from './deps'

export const TOKEN_PREFIX = 'orq_'

/** Write access implies read access on the same area; deleting and moving need write access somewhere. */
export function consistentScopes(requested: Iterable<Scope>): Scope[] {
  const set = new Set(requested)
  if (set.has('tasks:write')) set.add('tasks:read')
  if (set.has('docs:write')) set.add('docs:read')
  if (!set.has('tasks:write') && !set.has('docs:write')) set.delete('organize')
  return SCOPES.filter((s) => set.has(s))
}

/** Those of an access's projects that are there now, by id. */
type Names = ReadonlyMap<string, { name: string; position: string }>

const toTokenDTO = (t: typeof apiTokens.$inferSelect, workspaceName: string, names: Names): TokenDTO => ({
  id: t.id,
  name: t.name,
  workspaceId: t.workspaceId,
  workspaceName,
  prefix: t.prefix,
  scopes: t.scopes.filter((s): s is Scope => (SCOPES as readonly string[]).includes(s)),
  projectIds: t.projectIds,
  // As in the sidebar; one in the trash is left out, and comes back with it.
  projects:
    t.projectIds &&
    t.projectIds
      .flatMap((id) => (names.has(id) ? [{ id, ...names.get(id)! }] : []))
      .sort((a, b) => (a.position < b.position ? -1 : a.position > b.position ? 1 : 0))
      .map(({ id, name }) => ({ id, name })),
  createProjects: t.createProjects ?? true,
  createdAt: t.createdAt.toISOString(),
  lastUsedAt: t.lastUsedAt?.toISOString() ?? null,
  expiresAt: t.expiresAt?.toISOString() ?? null,
  revokedAt: t.revokedAt?.toISOString() ?? null,
  oauth: t.oauthClientId ? { clientId: t.oauthClientId, redirectUri: t.oauthRedirectUri ?? '' } : null,
})

export class TokenService {
  private readonly lastTouched = new Map<string, number>()

  constructor(
    private readonly deps: Deps,
    private readonly access: Access,
  ) {}

  private async names(rows: Array<typeof apiTokens.$inferSelect>): Promise<Names> {
    const ids = [...new Set(rows.flatMap((r) => r.projectIds ?? []))]
    if (ids.length === 0) return new Map()
    const found = await this.deps.db.select({ id: projects.id, name: projects.name, position: projects.position }).from(projects).where(inList(projects.id, ids))
    return new Map(found.map(({ id, ...project }) => [id, project]))
  }

  /** The chosen projects, each once: all of the workspace, or among those the access already had. */
  async projectsOfWorkspace(workspaceId: string, chosen: string[] | null | undefined, had: string[] | null = null) {
    if (!chosen) return null
    const ids = [...new Set(chosen)]
    const found = await this.deps.db.select({ id: projects.id }).from(projects).where(and(eq(projects.workspaceId, workspaceId), inList(projects.id, ids)))
    const known = new Set([...found.map((p) => p.id), ...(had ?? [])])
    if (ids.some((id) => !known.has(id))) throw badRequest('The projects must belong to the workspace')
    return ids
  }

  async list(actor: Actor): Promise<TokenDTO[]> {
    this.access.requireUser(actor)
    const rows = await this.deps.db
      .select({ token: apiTokens, workspaceName: workspaces.name })
      .from(apiTokens)
      .innerJoin(workspaces, eq(workspaces.id, apiTokens.workspaceId))
      .where(eq(apiTokens.userId, actor.userId))
      .orderBy(desc(apiTokens.createdAt))
    const names = await this.names(rows.map((r) => r.token))
    return rows.map((r) => toTokenDTO(r.token, r.workspaceName, names))
  }

  async create(actor: Actor, input: unknown): Promise<CreatedTokenDTO> {
    this.access.requireUser(actor)
    const data = parse(tokenCreateInput, input)
    await this.access.workspace(actor, data.workspaceId)
    const token = `${TOKEN_PREFIX}${randomToken(32)}`
    const scopes = consistentScopes(data.scopes)
    // "organize" alone gives nothing to read or write, so nothing to delete or move either.
    if (scopes.length === 0) throw badRequest('Allow at least read access to tasks or docs: "organize" alone gives none')
    const projectIds = await this.projectsOfWorkspace(data.workspaceId, data.projectIds)
    const [row] = await this.deps.db
      .insert(apiTokens)
      .values({
        userId: actor.userId,
        workspaceId: data.workspaceId,
        name: data.name,
        tokenHash: sha256(token),
        prefix: token.slice(0, 12),
        scopes,
        projectIds,
        // Limited to some projects, it creates none unless said.
        createProjects: data.createProjects ?? (data.projectIds ? false : null),
        expiresAt: data.expiresInDays ? new Date(Date.now() + data.expiresInDays * 86_400_000) : null,
      })
      .returning()
    const [w] = await this.deps.db.select({ name: workspaces.name }).from(workspaces).where(eq(workspaces.id, data.workspaceId))
    return { ...toTokenDTO(row!, w!.name, await this.names([row!])), token }
  }

  /**
   * Renames a token or an OAuth connection, lets it delete and move things or stops it, and says
   * which projects it reaches and whether it creates them. Tokens made before "delete and move"
   * existed don't have it until their owner turns it on. Nothing else of an access changes once
   * made: for other permissions or another date, a new one is safer.
   */
  async update(actor: Actor, tokenId: string, input: unknown): Promise<TokenDTO> {
    this.access.requireUser(actor)
    const { name, organize, projectIds, createProjects } = parse(tokenUpdateInput, input)
    const [current] = await this.deps.db
      .select({ token: apiTokens, workspaceName: workspaces.name })
      .from(apiTokens)
      .innerJoin(workspaces, eq(workspaces.id, apiTokens.workspaceId))
      .where(and(eq(apiTokens.id, tokenId), eq(apiTokens.userId, actor.userId), isNull(apiTokens.revokedAt)))
    if (!current) throw notFound('Token')
    const known = current.token.scopes.filter((s): s is Scope => (SCOPES as readonly string[]).includes(s))
    if (organize && !known.includes('tasks:write') && !known.includes('docs:write')) throw badRequest('Only a token that can make changes can also delete and move')
    const scopes = organize === undefined ? undefined : consistentScopes(organize ? [...known, 'organize'] : known.filter((s) => s !== 'organize'))
    const chosen = projectIds === undefined ? undefined : await this.projectsOfWorkspace(current.token.workspaceId, projectIds, current.token.projectIds)
    const [row] = await this.deps.db
      .update(apiTokens)
      .set({
        ...(name !== undefined && { name }),
        ...(scopes && { scopes }),
        ...(chosen !== undefined && { projectIds: chosen }),
        ...(createProjects !== undefined && { createProjects }),
      })
      .where(eq(apiTokens.id, tokenId))
      .returning()
    return toTokenDTO(row!, current.workspaceName, await this.names([row!]))
  }

  async revoke(actor: Actor, tokenId: string) {
    this.access.requireUser(actor)
    const [row] = await this.deps.db
      .update(apiTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(apiTokens.id, tokenId), eq(apiTokens.userId, actor.userId), isNull(apiTokens.revokedAt)))
      .returning({ id: apiTokens.id })
    if (!row) throw notFound('Token')
  }

  /** Resolves a bearer token into an agent actor, or null if invalid, expired, revoked or orphaned. */
  async authenticate(token: string): Promise<AgentActor | null> {
    if (!token.startsWith(TOKEN_PREFIX) || token.length > 100) return null
    const now = new Date()
    const [row] = await this.deps.db
      .select({ token: apiTokens })
      .from(apiTokens)
      .innerJoin(
        workspaceMembers,
        and(eq(workspaceMembers.workspaceId, apiTokens.workspaceId), eq(workspaceMembers.userId, apiTokens.userId)),
      )
      .where(
        and(
          eq(apiTokens.tokenHash, sha256(token)),
          isNull(apiTokens.revokedAt),
          or(isNull(apiTokens.expiresAt), gt(apiTokens.expiresAt, now)),
        ),
      )
      .limit(1)
    return row ? this.actorFor(row.token, now) : null
  }

  /**
   * The agent acting with a valid token (or OAuth grant); records when it was last used. `only`
   * narrows it further: an OAuth access token refreshed with fewer scopes than its grant.
   */
  async actorFor(t: typeof apiTokens.$inferSelect, now: Date, only?: string[] | null): Promise<AgentActor> {
    // Throttle last-used writes to one per minute per token.
    const last = this.lastTouched.get(t.id) ?? 0
    if (now.getTime() - last > 60_000) {
      this.lastTouched.set(t.id, now.getTime())
      await this.deps.db.update(apiTokens).set({ lastUsedAt: now }).where(eq(apiTokens.id, t.id))
    }
    return {
      kind: 'agent',
      userId: t.userId,
      tokenId: t.id,
      name: t.name,
      workspaceId: t.workspaceId,
      scopes: new Set(t.scopes.filter((s): s is Scope => (SCOPES as readonly string[]).includes(s) && (!only || only.includes(s)))),
      projects: t.projectIds && new Set(t.projectIds),
      createProjects: t.createProjects ?? true,
    }
  }
}
