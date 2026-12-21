import { Client as McpClient } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { type AccessLevel, type ActivityDTO, type HistoryEntryDTO, MAX_MARKDOWN, MCP_TOOL_GROUPS, type McpToolNeed, scopesFromLevels } from '@orqevio/shared'
import { strFromU8, unzipSync } from 'fflate'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { VERSION } from '../src/version'
import { Client, type Harness, ORIGIN, createHarness, seedBoard, signUp } from './harness'

let h: Harness
beforeAll(async () => {
  h = await createHarness()
})
afterAll(async () => h.close())

async function createToken(client: Client, workspaceId: string, scopes: string[], name = 'Claude') {
  const res = await client.post('/api/tokens', { name, workspaceId, scopes, expiresInDays: 30 })
  expect(res.status).toBe(201)
  return res.body as { id: string; token: string; scopes: string[] }
}

async function connect(token: string) {
  const client = new McpClient({ name: 'test', version: '1.0.0' })
  const transport = new StreamableHTTPClientTransport(new URL('http://localhost:3000/mcp'), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
    fetch: async (url, init) => h.app.request(String(url), init as RequestInit),
  })
  await client.connect(transport)
  return client
}

const text = (result: unknown) => {
  const r = result as { content: Array<{ type: string; text: string }> }
  return r.content[0]!.text
}
const data = (result: unknown) => JSON.parse(text(result))

describe('agent tokens', () => {
  it('stores only a hash, returns the token once and expands write to read', async () => {
    const { client, workspaceId } = await signUp(h)
    const token = await createToken(client, workspaceId, ['docs:write'])
    expect(token.token).toMatch(/^orq_/)
    expect(token.scopes.sort()).toEqual(['docs:read', 'docs:write'])
    const list = await client.get('/api/tokens')
    expect(list.body[0]).not.toHaveProperty('token')
    expect(list.body[0].prefix).toBe(token.token.slice(0, 12))
  })

  it('tells MCP clients the version of this copy', async () => {
    const { client, workspaceId } = await signUp(h, 'Versión')
    const { token } = await createToken(client, workspaceId, ['tasks:read'])
    expect((await connect(token)).getServerVersion()).toMatchObject({ name: 'orqevio', version: VERSION })
  })

  it('enforces scopes on the shared REST API', async () => {
    const { client, workspaceId } = await signUp(h)
    const { boardId, columns } = await seedBoard(client, workspaceId)
    const reader = new Client(h, (await createToken(client, workspaceId, ['tasks:read'])).token)
    expect((await reader.get(`/api/boards/${boardId}`)).status).toBe(200)
    const denied = await reader.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Nope' })
    expect(denied.status).toBe(403)
    expect(denied.body.error.code).toBe('missing_scope')
    // Token management and account endpoints are session-only.
    expect((await reader.get('/api/tokens')).status).toBe(403)
    expect((await reader.get('/api/auth/me')).status).toBe(403)
  })

  it('deletes to the trash only with permission to delete and move, and people bring it back', async () => {
    const { client, workspaceId } = await signUp(h)
    const { projectId, boardId, columns } = await seedBoard(client, workspaceId)
    const card = await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Con todo' })
    const writer = new Client(h, (await createToken(client, workspaceId, ['tasks:write', 'docs:write'])).token)
    const organizer = new Client(h, (await createToken(client, workspaceId, ['tasks:write', 'docs:write', 'organize'], 'Ordenador')).token)
    const label = await writer.post(`/api/boards/${boardId}/labels`, { name: 'Urgente', color: 'tomato' })
    expect(label.status).toBe(201)
    expect((await writer.patch(`/api/labels/${label.body.id}`, { name: 'Muy urgente' })).status).toBe(200)
    const checklist = await writer.post(`/api/cards/${card.body.id}/checklists`, { title: 'Pasos' })
    const item = await writer.post(`/api/checklists/${checklist.body.id}/items`, { text: 'Primero' })
    const page = await client.post(`/api/projects/${projectId}/pages`, { title: 'Notas' })
    expect((await writer.post(`/api/cards/${card.body.id}/pages`, { pageId: page.body.id })).status).toBe(204)
    const file = await client.upload(`/api/cards/${card.body.id}/attachments`, 'hola', { name: 'nota.txt', type: 'text/plain' })
    expect(file.status).toBe(201)

    const urls = [
      `/api/cards/${card.body.id}/pages/${page.body.id}`,
      `/api/checklist-items/${item.body.id}`,
      `/api/checklists/${checklist.body.id}`,
      `/api/labels/${label.body.id}`,
      `/api/attachments/${file.body.id}`,
    ]
    // Without the permission, nothing goes.
    for (const url of urls) {
      const denied = await writer.del(url)
      expect(denied.status, url).toBe(403)
      expect(denied.body.error.code, url).toBe('missing_scope')
    }
    const kept = await client.get(`/api/cards/${card.body.id}`)
    expect(kept.body.checklists[0].items).toHaveLength(1)
    expect(kept.body.pages.map((p: { id: string }) => p.id)).toEqual([page.body.id])
    expect(kept.body.attachmentList).toHaveLength(1)

    // With it, each goes to the trash, attributed to the agent.
    for (const url of urls) {
      const done = await organizer.del(url)
      expect(done.status, url).toBe(200)
      expect(done.body.trashId, url).toEqual(expect.any(String))
    }
    const emptied = await client.get(`/api/cards/${card.body.id}`)
    expect(emptied.body).toMatchObject({ checklists: [], pages: [], labels: [], attachmentList: [] })
    const activity = (await client.get(`/api/workspaces/${workspaceId}/activity`)).body as Array<{ action: string; summary: string; actor: { kind: string; name: string } }>
    const entry = (action: string) => activity.find((a) => a.action === action)
    expect(entry('label.created')).toMatchObject({ summary: 'Urgente', actor: { kind: 'agent' } })
    expect(entry('label.deleted')).toMatchObject({ summary: 'Muy urgente', actor: { kind: 'agent', name: 'Ordenador' } })
    expect(entry('card.unlinked')).toMatchObject({ summary: 'Con todo', meta: { page: 'Notas' }, actor: { kind: 'agent' } })

    // Only people see the trash and bring things back.
    expect((await organizer.get(`/api/workspaces/${workspaceId}/trash`)).status).toBe(403)
    const listed = async () => (await client.get(`/api/workspaces/${workspaceId}/trash`)).body as Array<{ trashId: string; key: string; kind: string }>
    const trash = await listed()
    // The item, deleted before its checklist, waits inside it.
    expect(trash.map((t) => t.kind).sort()).toEqual(['attachment', 'checklist', 'label', 'link'])
    expect((await organizer.post(`/api/trash/${trash[0]!.trashId}/restore`)).status).toBe(403)
    expect((await organizer.del(`/api/trash/${trash[0]!.trashId}`)).status).toBe(403)
    expect((await organizer.post(`/api/workspaces/${workspaceId}/trash/restore`, { key: trash[0]!.key })).status).toBe(403)
    expect((await organizer.del(`/api/workspaces/${workspaceId}/trash/${trash[0]!.key}`)).status).toBe(403)
    for (const entry of trash) expect((await client.post(`/api/trash/${entry.trashId}/restore`)).status).toBe(200)
    for (const entry of await listed()) expect((await client.post(`/api/trash/${entry.trashId}/restore`)).status).toBe(200)
    expect(await listed()).toEqual([])
    const back = await client.get(`/api/cards/${card.body.id}`)
    expect(back.body.checklists[0].items).toHaveLength(1)
    expect(back.body.pages.map((p: { id: string }) => p.id)).toEqual([page.body.id])
    expect((await client.get(`/api/boards/${boardId}`)).body.labels.map((l: { name: string }) => l.name)).toEqual(['Muy urgente'])
    expect(back.body.attachmentList.map((a: { filename: string }) => a.filename)).toEqual(['nota.txt'])

    // Removing a link that is no longer there changes nothing, puts nothing in the trash and logs nothing.
    expect((await client.del(`/api/cards/${card.body.id}/pages/${page.body.id}`)).status).toBe(200)
    expect((await client.del(`/api/cards/${card.body.id}/pages/${page.body.id}`)).body).toEqual({ trashId: null })
    const again = (await client.get(`/api/workspaces/${workspaceId}/activity`)).body as Array<{ action: string }>
    expect(again.filter((a) => a.action === 'card.unlinked')).toHaveLength(2)
  })

  it('lets an agent allowed to delete and move reorganise a project, but never what only people do', async () => {
    const { client, workspaceId } = await signUp(h)
    const { projectId, boardId, columns } = await seedBoard(client, workspaceId)
    const other = await seedBoard(client, workspaceId)
    const card = await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Viajera' })
    const page = await client.post(`/api/projects/${projectId}/pages`, { title: 'Arriba' })
    const child = await client.post(`/api/projects/${projectId}/pages`, { title: 'Hija' })
    const file = await client.upload(`/api/cards/${card.body.id}/attachments`, 'datos', { name: 'datos.csv', type: 'text/csv' })
    const writer = new Client(h, (await createToken(client, workspaceId, ['tasks:write', 'docs:write'])).token)
    const tasksOnly = new Client(h, (await createToken(client, workspaceId, ['tasks:write', 'organize'])).token)
    const organizer = new Client(h, (await createToken(client, workspaceId, ['tasks:write', 'docs:write', 'organize'])).token)

    // Moving within a board or a project needs only write access, as before.
    expect((await writer.post(`/api/cards/${card.body.id}/move`, { columnId: columns[1]!.id, index: 0 })).status).toBe(200)
    expect((await writer.post(`/api/pages/${child.body.id}/move`, { parentId: page.body.id, index: 0 })).status).toBe(204)
    // To another board, or a file elsewhere, needs the permission, and write access on both sides.
    const across = await writer.post(`/api/cards/${card.body.id}/move`, { columnId: other.columns[0]!.id, index: 0 })
    expect(across.status).toBe(403)
    expect(across.body.error.code).toBe('missing_scope')
    expect((await writer.post(`/api/attachments/${file.body.id}/move`, { pageId: page.body.id })).status).toBe(403)
    expect((await tasksOnly.post(`/api/attachments/${file.body.id}/move`, { pageId: page.body.id })).status).toBe(403)
    expect((await organizer.post(`/api/cards/${card.body.id}/move`, { columnId: other.columns[0]!.id, index: 0 })).status).toBe(200)
    const moved = await organizer.post(`/api/attachments/${file.body.id}/move`, { pageId: page.body.id })
    expect(moved.status).toBe(200)
    expect((await client.get(`/api/pages/${page.body.id}`)).body.attachments.map((a: { id: string }) => a.id)).toEqual([file.body.id])
    expect((await client.get(`/api/cards/${card.body.id}`)).body).toMatchObject({ board: { id: other.boardId }, attachmentList: [] })
    // Reading a file takes read access to where it is now.
    expect((await tasksOnly.get(`/api/attachments/${file.body.id}`)).status).toBe(403)
    expect((await organizer.get(`/api/attachments/${file.body.id}`)).status).toBe(200)

    // Removing a link between a card and a page takes reading both, as making one does.
    const linked = await client.post(`/api/projects/${projectId}/pages`, { title: 'Enlazada' })
    expect((await client.post(`/api/cards/${card.body.id}/pages`, { pageId: linked.body.id })).status).toBe(204)
    expect((await tasksOnly.del(`/api/cards/${card.body.id}/pages/${linked.body.id}`)).status).toBe(403)
    expect((await organizer.del(`/api/cards/${card.body.id}/pages/${linked.body.id}`)).status).toBe(200)

    // Deleting a project takes write access to both its tasks and its documents.
    expect((await tasksOnly.del(`/api/projects/${projectId}`)).status).toBe(403)
    expect((await organizer.del(`/api/columns/${columns[2]!.id}`)).status).toBe(200)
    expect((await organizer.del(`/api/boards/${boardId}`)).status).toBe(200)
    expect((await organizer.del(`/api/pages/${child.body.id}`)).status).toBe(200)
    expect((await organizer.del(`/api/projects/${projectId}`)).status).toBe(200)

    // What only people do stays theirs: the workspace, the trash, the tokens, the account.
    expect((await organizer.del(`/api/workspaces/${workspaceId}`)).status).toBe(403)
    const trash = (await client.get(`/api/workspaces/${workspaceId}/trash`)).body as Array<{ id: string }>
    expect((await organizer.del(`/api/trash/${trash[0]!.id}`)).status).toBe(403)
    expect((await organizer.get('/api/tokens')).status).toBe(403)
    expect((await organizer.patch('/api/account', { name: 'Agente' })).status).toBe(403)
  })

  it('lets people turn deleting and moving on or off for a token, only theirs and only with write access', async () => {
    const { client, workspaceId } = await signUp(h)
    const { columns } = await seedBoard(client, workspaceId)
    const card = await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Prueba' })
    // A token from before this permission existed.
    const old = await createToken(client, workspaceId, ['tasks:write'])
    expect(old.scopes).not.toContain('organize')
    const agent = new Client(h, old.token)
    expect((await agent.del(`/api/cards/${card.body.id}`)).status).toBe(403)

    const on = await client.patch(`/api/tokens/${old.id}`, { organize: true })
    expect(on.status).toBe(200)
    expect(on.body.scopes).toEqual(['tasks:read', 'tasks:write', 'organize'])
    const second = await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Otra' })
    expect((await agent.del(`/api/cards/${second.body.id}`)).status).toBe(200)
    expect((await client.patch(`/api/tokens/${old.id}`, { organize: false })).body.scopes).toEqual(['tasks:read', 'tasks:write'])
    expect((await agent.del(`/api/cards/${card.body.id}`)).status).toBe(403)

    // Reading alone can't delete or move; asking for it at creation is dropped too.
    const reader = await createToken(client, workspaceId, ['tasks:read', 'organize'])
    expect(reader.scopes).toEqual(['tasks:read'])
    expect((await client.patch(`/api/tokens/${reader.id}`, { organize: true })).status).toBe(400)
    // Only its owner changes it, from the app.
    const stranger = await signUp(h, 'Otra Persona')
    expect((await stranger.client.patch(`/api/tokens/${old.id}`, { organize: true })).status).toBe(404)
    expect((await agent.patch(`/api/tokens/${old.id}`, { organize: true })).status).toBe(403)
    expect((await client.del(`/api/tokens/${old.id}`)).status).toBe(204)
    expect((await client.patch(`/api/tokens/${old.id}`, { organize: true })).status).toBe(404)
  })

  it('renames an access, and nothing else of it changes', async () => {
    const { client, workspaceId } = await signUp(h, 'Renombrar acceso')
    const made = await createToken(client, workspaceId, ['tasks:read', 'tasks:write'], 'Claude')
    const agent = new Client(h, made.token)
    const listed = async () => ((await client.get('/api/tokens')).body as Array<Record<string, unknown>>).find((t) => t.id === made.id)!
    const before = await listed()

    const renamed = await client.patch(`/api/tokens/${made.id}`, { name: 'Claude del portátil' })
    expect(renamed.status).toBe(200)
    expect(renamed.body.name).toBe('Claude del portátil')
    expect(await listed()).toEqual({ ...before, name: 'Claude del portátil' })
    // It still works as it did.
    expect((await agent.get(`/api/workspaces/${workspaceId}/overview`)).status).toBe(200)

    // Renamed and allowed to delete and move at once; a name that isn't one, or nothing, is refused.
    expect((await client.patch(`/api/tokens/${made.id}`, { name: 'Claude', organize: true })).body).toMatchObject({ name: 'Claude', scopes: ['tasks:read', 'tasks:write', 'organize'] })
    // Renamed alone again, it keeps deleting and moving.
    expect((await client.patch(`/api/tokens/${made.id}`, { name: 'Claude otra vez' })).body).toMatchObject({ name: 'Claude otra vez', scopes: ['tasks:read', 'tasks:write', 'organize'] })
    expect((await client.patch(`/api/tokens/${made.id}`, { name: '' })).status).toBe(400)
    expect((await client.patch(`/api/tokens/${made.id}`, { name: 'x'.repeat(61) })).status).toBe(400)
    expect((await client.patch(`/api/tokens/${made.id}`, {})).status).toBe(400)
    // Only its owner renames it, from the app, while it lasts.
    expect((await (await signUp(h, 'Ajena')).client.patch(`/api/tokens/${made.id}`, { name: 'Mío' })).status).toBe(404)
    expect((await agent.patch(`/api/tokens/${made.id}`, { name: 'Yo' })).status).toBe(403)
    expect((await client.del(`/api/tokens/${made.id}`)).status).toBe(204)
    expect((await client.patch(`/api/tokens/${made.id}`, { name: 'Tarde' })).status).toBe(404)
  })

  it('binds tokens to one workspace and honours revocation', async () => {
    const a = await signUp(h)
    const extra = await a.client.post('/api/workspaces', { name: 'Otro espacio' })
    const other = await seedBoard(a.client, extra.body.id)
    const token = await createToken(a.client, a.workspaceId, ['tasks:read', 'tasks:write'])
    const agent = new Client(h, token.token)
    expect((await agent.get(`/api/boards/${other.boardId}`)).status).toBe(404)
    expect((await agent.get('/api/workspaces')).body.map((w: { id: string }) => w.id)).toEqual([a.workspaceId])
    expect((await a.client.del(`/api/tokens/${token.id}`)).status).toBe(204)
    const revoked = await agent.get('/api/workspaces')
    expect(revoked.status).toBe(401)
    expect(revoked.body.error.code).toBe('invalid_token')
  })
})

describe('MCP server', () => {
  it('rejects requests without a valid token', async () => {
    const res = await h.app.request('/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    })
    expect(res.status).toBe(401)
    expect(res.headers.get('www-authenticate')).toContain('Bearer')
  })

  it('exposes only the tools allowed by the token and never vault tools', async () => {
    const { client, workspaceId } = await signUp(h)
    const docsOnly = await connect((await createToken(client, workspaceId, ['docs:read'])).token)
    const names = (await docsOnly.listTools()).tools.map((t) => t.name).sort()
    expect(names).toEqual(['list_pages', 'list_projects', 'read_attachment', 'read_page', 'search'])

    const full = await connect((await createToken(client, workspaceId, ['tasks:write', 'docs:write'])).token)
    const all = (await full.listTools()).tools.map((t) => t.name)
    expect(all).toEqual(expect.arrayContaining(['create_card', 'move_card', 'create_page', 'update_page', 'link_card_to_page']))
    expect(all.some((n) => /vault|password|secret|credential/i.test(n))).toBe(false)
    expect(all).toEqual(expect.arrayContaining(['upload_attachment', 'rename_attachment', 'read_attachment', 'move_page']))
    expect(all.filter((n) => n.startsWith('delete_') || n === 'move_attachment' || n === 'unlink_card_from_page')).toEqual([])
    expect(all).toContain('create_project')
    expect(all).not.toContain('update_project')
    const instructions = full.getInstructions() ?? ''
    expect(instructions).toContain('never accessible')
    // Addresses copied from the browser: which tool reads each, and what a miss may mean.
    expect(instructions).toContain('/w/<workspace_id>/d/<page_id> is a page (read_page)')
    expect(instructions).toContain('?card=<card_id>')
    expect(instructions).toContain('another workspace')
    expect(instructions).toContain('bring it back from the trash')

    // Allowed to delete and move: the tools to do it, marked as destructive, and never anything for good.
    const organizer = await connect((await createToken(client, workspaceId, ['tasks:write', 'docs:write', 'organize'])).token)
    const tools = (await organizer.listTools()).tools
    const deletes = tools.filter((t) => t.annotations?.destructiveHint).map((t) => t.name).sort()
    expect(deletes).toEqual([
      'delete_attachment',
      'delete_board',
      'delete_card',
      'delete_checklist',
      'delete_checklist_item',
      'delete_column',
      'delete_comment',
      'delete_label',
      'delete_page',
      'delete_project',
      'unlink_card_from_page',
    ])
    expect(tools.map((t) => t.name)).toContain('move_attachment')
    expect(tools.some((t) => /purge|empty|trash|workspace|token|account/i.test(t.name))).toBe(false)
    expect(organizer.getInstructions()).toContain('never empty the trash')
    // Tasks only: nothing that touches documents or a whole project.
    const tasksOnly = await connect((await createToken(client, workspaceId, ['tasks:write', 'organize'])).token)
    const names2 = (await tasksOnly.listTools()).tools.map((t) => t.name)
    expect(names2).toContain('delete_card')
    expect(names2).not.toContain('delete_page')
    expect(names2).not.toContain('delete_project')
    expect(names2).not.toContain('unlink_card_from_page')
  })

  it('gives the activity a page at a time, without skipping what happened in the same millisecond', async () => {
    const { client, workspaceId } = await signUp(h)
    const { columns } = await seedBoard(client, workspaceId)
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-20T10:00:00.000Z') })
    try {
      for (let i = 1; i <= 7; i++) await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: `Tarjeta ${i}` })
    } finally {
      vi.useRealTimers()
    }
    // «See more» asks for what comes after the last entry it has: its time and the entry itself.
    const seen: ActivityDTO[] = []
    let after = ''
    for (let pages = 0; pages < 10; pages++) {
      const page = (await client.get(`/api/workspaces/${workspaceId}/activity?limit=3${after}`)).body as ActivityDTO[]
      seen.push(...page)
      if (page.length < 3) break
      after = `&before=${encodeURIComponent(page.at(-1)!.createdAt)}&beforeId=${page.at(-1)!.id}`
    }
    expect(seen.filter((e) => e.action === 'card.created').map((e) => e.summary)).toEqual([7, 6, 5, 4, 3, 2, 1].map((i) => `Tarjeta ${i}`))
    expect(new Set(seen.map((e) => e.id)).size).toBe(seen.length)
  })

  it('keeps its place in the activity when the last entry it got merges with a later one', async () => {
    const { client, workspaceId } = await signUp(h)
    const { columns } = await seedBoard(client, workspaceId)
    const agent = new Client(h, (await createToken(client, workspaceId, ['tasks:read', 'tasks:write'])).token)
    const cards: string[] = []
    for (let i = 1; i <= 7; i++) cards.push((await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: `Tarjeta ${i}` })).body.id)
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-20T10:00:00.000Z') })
    try {
      // Seven renames by the agent in the same millisecond.
      for (const [i, id] of cards.entries()) expect((await agent.patch(`/api/cards/${id}`, { title: `Renombrada ${i + 1}` })).status).toBe(200)
      const first = (await client.get(`/api/workspaces/${workspaceId}/activity?agents=1&limit=3`)).body as ActivityDTO[]
      expect(first.map((e) => e.summary)).toEqual(['Renombrada 7', 'Renombrada 6', 'Renombrada 5'])
      // The agent renames the last one it got again: its entry takes the new time and goes to the top.
      vi.setSystemTime(new Date('2026-11-20T10:00:05.000Z'))
      expect((await agent.patch(`/api/cards/${cards[4]}`, { title: 'Renombrada 5 otra vez' })).status).toBe(200)
      const last = first.at(-1)!
      const next = (await client.get(`/api/workspaces/${workspaceId}/activity?agents=1&limit=3&before=${encodeURIComponent(last.createdAt)}&beforeId=${last.id}`)).body as ActivityDTO[]
      expect(next.map((e) => e.summary)).toEqual(['Renombrada 4', 'Renombrada 3', 'Renombrada 2'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('has every tool in the Agents page catalog, each with what it needs to be seen', async () => {
    const { client, workspaceId } = await signUp(h)
    const seen = async (tasks: AccessLevel, docs: AccessLevel, organize = false) => {
      const mcp = await connect((await createToken(client, workspaceId, scopesFromLevels({ tasks, docs, organize }))).token)
      const names = (await mcp.listTools()).tools.map((t) => t.name)
      await mcp.close()
      return names
    }
    const catalog = MCP_TOOL_GROUPS.flatMap((group) => group.tools.map((tool) => ({ tool, need: group.need as McpToolNeed })))

    // The same tools, each once: one the server adds shows on the page, or this fails.
    const everything = await seen('write', 'write', true)
    expect(catalog.map((t) => t.tool).sort()).toEqual([...everything].sort())

    // «Can delete and move» marks exactly the tools that need it.
    const withoutOrganize = await seen('write', 'write')
    expect(catalog.filter((t) => !withoutOrganize.includes(t.tool)).map((t) => t.tool)).toEqual(catalog.filter((t) => t.need === 'organize').map((t) => t.tool))

    // The least that each need names is enough to see the tools.
    const least: Record<Exclude<McpToolNeed, 'organize'>, Array<[AccessLevel, AccessLevel]>> = {
      read: [
        ['read', 'none'],
        ['none', 'read'],
      ],
      // Writing in one area, reading the other: link_card_to_page joins the two.
      write: [
        ['write', 'read'],
        ['read', 'write'],
      ],
      tasksRead: [['read', 'none']],
      tasksWrite: [['write', 'none']],
      docsRead: [['none', 'read']],
      docsWrite: [['none', 'write']],
    }
    for (const [need, accesses] of Object.entries(least)) {
      for (const [tasks, docs] of accesses) {
        const names = await seen(tasks, docs)
        const missing = catalog.filter((t) => t.need === need && !names.includes(t.tool)).map((t) => t.tool)
        expect(missing, `${need} with tasks ${tasks}, docs ${docs}`).toEqual([])
      }
    }
  })

  it('lets an agent organise a board and document it through the shared services', async () => {
    const { client, workspaceId } = await signUp(h)
    const { projectId, boardId, columns } = await seedBoard(client, workspaceId)
    const token = await createToken(client, workspaceId, ['tasks:write', 'docs:write'], 'Agente de prueba')
    const mcp = await connect(token.token)

    const projects = data(await mcp.callTool({ name: 'list_projects', arguments: {} }))
    expect(projects.projects[0].boards[0].id).toBe(boardId)

    const created = data(
      await mcp.callTool({
        name: 'create_card',
        arguments: { column_id: columns[0]!.id, title: 'Revisar contratos', due_date: '2026-12-15', description: '- [ ] Proveedor A' },
      }),
    )
    expect(created.created).toBe(true)
    const openCards = async () => {
      const listed = data(await mcp.callTool({ name: 'list_projects', arguments: {} }))
      return listed.projects.flatMap((p: { boards: Array<{ id: string; open_cards: number }> }) => p.boards).find((b: { id: string }) => b.id === boardId).open_cards
    }
    expect(await openCards()).toBe(1)
    await mcp.callTool({ name: 'move_card', arguments: { card_id: created.card_id, column_id: columns[1]!.id, index: 0 } })
    const items = data(await mcp.callTool({ name: 'add_checklist_items', arguments: { card_id: created.card_id, items: ['Leer', 'Firmar'] } }))
    await mcp.callTool({ name: 'update_checklist_item', arguments: { item_id: items.items[0].id, done: true } })

    const board = data(await mcp.callTool({ name: 'get_board', arguments: { board_id: boardId } }))
    const inProgress = board.columns.find((c: { id: string }) => c.id === columns[1]!.id)
    expect(inProgress.cards[0]).toMatchObject({ title: 'Revisar contratos', checklist: '1/2', due: '2026-12-15T12:00:00.000Z' })

    const page = data(
      await mcp.callTool({
        name: 'create_page',
        arguments: { project_id: projectId, title: 'Contratos', content: `Seguimiento en [Revisar contratos](/card/${created.card_id}).` },
      }),
    )
    // Card descriptions carry a version too: an edit from an old one is refused.
    const fetched = data(await mcp.callTool({ name: 'get_card', arguments: { card_id: created.card_id } }))
    expect(fetched.version).toBe(1)
    const described = data(await mcp.callTool({ name: 'update_card', arguments: { card_id: created.card_id, description: 'Plazo: viernes', base_version: 1 } }))
    expect(described.version).toBe(2)
    const stale = await mcp.callTool({ name: 'update_card', arguments: { card_id: created.card_id, description: 'Pisada', base_version: 1 } })
    expect(stale.isError).toBe(true)
    expect(data(await mcp.callTool({ name: 'get_card', arguments: { card_id: created.card_id } }))).toMatchObject({ description: 'Plazo: viernes', version: 2 })

    // Ticked off and back by the agent: the card stays in its column, and its version is the description's.
    expect(inProgress.cards[0].completed).toBe(false)
    const ticked = data(await mcp.callTool({ name: 'update_card', arguments: { card_id: created.card_id, completed: true } }))
    expect(ticked.version).toBe(2)
    expect(data(await mcp.callTool({ name: 'get_card', arguments: { card_id: created.card_id } }))).toMatchObject({ completed: true, column: { id: columns[1]!.id } })
    const ticks = data(await mcp.callTool({ name: 'get_board', arguments: { board_id: boardId } }))
    expect(ticks.columns.find((c: { id: string }) => c.id === columns[1]!.id).cards[0]).toMatchObject({ id: created.card_id, completed: true })
    await mcp.callTool({ name: 'update_card', arguments: { card_id: created.card_id, completed: false } })
    expect(data(await mcp.callTool({ name: 'get_card', arguments: { card_id: created.card_id } })).completed).toBe(false)
    const done = data(await mcp.callTool({ name: 'create_card', arguments: { column_id: columns[2]!.id, title: 'Ya hecha', completed: true } }))
    expect((await client.get(`/api/cards/${done.card_id}`)).body.completed).toBe(true)
    await mcp.callTool({ name: 'archive_card', arguments: { card_id: done.card_id } })

    const appended = data(await mcp.callTool({ name: 'update_page', arguments: { page_id: page.page_id, content: '## Anexo', mode: 'append' } }))
    expect(appended.version).toBe(2)
    const conflict = await mcp.callTool({ name: 'update_page', arguments: { page_id: page.page_id, content: 'x', base_version: 1 } })
    expect(conflict.isError).toBe(true)
    const read = text(await mcp.callTool({ name: 'read_page', arguments: { page_id: page.page_id } }))
    expect(read).toContain('version: 2')
    expect(read).toContain('## Anexo')

    // The person sees the agent's work, attributed to the token.
    const card = await client.get(`/api/cards/${created.card_id}`)
    expect(card.body.createdBy).toEqual({ kind: 'agent', id: token.id, name: 'Agente de prueba' })
    expect(card.body.pages.map((p: { id: string }) => p.id)).toEqual([page.page_id])
    const activity = await client.get(`/api/workspaces/${workspaceId}/activity?agents=1`)
    expect(activity.body.map((a: { action: string }) => a.action)).toEqual(
      expect.arrayContaining(['card.created', 'card.moved', 'page.created', 'page.updated']),
    )

    // Without permission to delete and move, there is no tool to delete, and the REST route refuses.
    const rest = new Client(h, token.token)
    expect((await rest.del(`/api/cards/${created.card_id}`)).status).toBe(403)
    const archived = data(await mcp.callTool({ name: 'archive_card', arguments: { card_id: created.card_id } }))
    expect(archived.archived).toBe(true)
    expect(await openCards()).toBe(0)
  })

  it('lets an agent with write access start a project in an empty workspace, but not rename it', async () => {
    const { client } = await signUp(h)
    const empty = await client.post('/api/workspaces', { name: 'Vacío' })
    expect(empty.status).toBe(201)

    // A read-only agent learns why it can't start, instead of an empty list without a word.
    const reader = await connect((await createToken(client, empty.body.id, ['tasks:read', 'docs:read'])).token)
    expect((await reader.listTools()).tools.map((t) => t.name)).not.toContain('create_project')
    const nothing = data(await reader.callTool({ name: 'list_projects', arguments: {} }))
    expect(nothing.projects).toEqual([])
    expect(nothing.hint).toContain('Ask the person')

    const token = await createToken(client, empty.body.id, ['docs:write'], 'Redactor')
    const writer = await connect(token.token)
    expect(data(await writer.callTool({ name: 'list_projects', arguments: {} })).hint).toContain('create_project')
    const created = data(await writer.callTool({ name: 'create_project', arguments: { name: 'Manual', description: 'Guías de uso', color: 'jade' } }))
    expect(created).toMatchObject({ created: true, name: 'Manual' })
    const listed = data(await writer.callTool({ name: 'list_projects', arguments: {} }))
    expect(listed.hint).toBeUndefined()
    expect(listed.projects).toEqual([{ id: created.project_id, name: 'Manual', description: 'Guías de uso', pages: [] }])
    const page = data(await writer.callTool({ name: 'create_page', arguments: { project_id: created.project_id, title: 'Primeros pasos' } }))
    expect(page.created).toBe(true)

    // The person sees who created it; renaming and deleting stay in the app.
    const activity = await client.get(`/api/workspaces/${empty.body.id}/activity?agents=1`)
    expect(activity.body.find((a: { action: string }) => a.action === 'project.created')).toMatchObject({ summary: 'Manual' })
    const rest = new Client(h, token.token)
    expect((await rest.patch(`/api/projects/${created.project_id}`, { name: 'Otro' })).status).toBe(403)
    expect((await rest.del(`/api/projects/${created.project_id}`)).status).toBe(403)

    // A colour from another tool can come along as #rrggbb, written as the app writes it; anything else can't.
    const copied = data(await writer.callTool({ name: 'create_project', arguments: { name: 'Copiado', color: '#61BD4F' } }))
    const overview = (await client.get(`/api/workspaces/${empty.body.id}/overview`)).body
    expect(overview.projects.find((p: { id: string }) => p.id === copied.project_id).color).toBe('#61bd4f')
    for (const color of ['green', '#61bd4', 'rgb(97, 189, 79)']) {
      expect((await writer.callTool({ name: 'create_project', arguments: { name: 'Mal', color } })).isError, color).toBe(true)
    }
  })

  it('lets an agent tidy up with tools that delete to the trash and move, and people undo it', async () => {
    const { client, workspaceId } = await signUp(h)
    const { projectId, boardId, columns } = await seedBoard(client, workspaceId)
    const other = await seedBoard(client, workspaceId)
    const token = await createToken(client, workspaceId, ['tasks:write', 'docs:write', 'organize'], 'Ordenador')
    const mcp = await connect(token.token)
    const call = async (name: string, args: Record<string, unknown>) => {
      const res = await mcp.callTool({ name, arguments: args })
      expect(res.isError, `${name}: ${text(res)}`).toBeFalsy()
      return res
    }
    const label = await client.post(`/api/boards/${boardId}/labels`, { name: 'Urgente', color: 'tomato' })
    const card = data(await call('create_card', { column_id: columns[0]!.id, title: 'Mudanza', label_ids: [label.body.id] }))
    const doc = data(await call('create_page', { project_id: projectId, title: 'Guía' }))
    const sub = data(await call('create_page', { project_id: projectId, title: 'Anexo' }))

    // Pages: an icon and a place in the tree.
    await call('update_page', { page_id: doc.page_id, icon: '📘' })
    await call('move_page', { page_id: sub.page_id, parent_id: doc.page_id, index: 0 })
    const guide = await client.get(`/api/pages/${doc.page_id}`)
    expect(guide.body).toMatchObject({ icon: '📘', children: [{ id: sub.page_id }] })

    // Files: up as text or base64, read back, moved to a page.
    const note = data(await call('upload_attachment', { card_id: card.card_id, filename: 'notas.md', mime_type: 'text/markdown', content: '# Lista\n- Cajas' }))
    expect(note.attachment).toMatchObject({ name: 'notas.md', size: 15 })
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a5bd4b1f0000000049454e44ae426082', 'hex')
    const image = data(await call('upload_attachment', { card_id: card.card_id, filename: 'plano.png', content: png.toString('base64'), encoding: 'base64' }))
    expect(image.attachment.type).toBe('image/png')
    const listed = data(await call('get_card', { card_id: card.card_id }))
    expect(listed.attachments.map((a: { name: string }) => a.name).sort()).toEqual(['notas.md', 'plano.png'])
    const read = (await call('read_attachment', { attachment_id: note.attachment.id })) as { content: Array<{ type: string; text?: string }> }
    expect(read.content[1]).toEqual({ type: 'text', text: '# Lista\n- Cajas' })
    const seen = (await call('read_attachment', { attachment_id: image.attachment.id })) as { content: Array<{ type: string; data?: string; mimeType?: string }> }
    expect(seen.content[1]).toMatchObject({ type: 'image', mimeType: 'image/png', data: png.toString('base64') })
    const tooBig = await mcp.callTool({ name: 'upload_attachment', arguments: { page_id: doc.page_id, filename: 'grande.txt', content: 'x'.repeat(5 * 1024 * 1024 + 1) } })
    expect(tooBig.isError).toBe(true)
    expect(text(tooBig)).toContain('5 MB')
    await call('move_attachment', { attachment_id: note.attachment.id, page_id: doc.page_id })
    expect(text(await call('read_page', { page_id: doc.page_id }))).toContain(`notas.md (${note.attachment.id}`)
    const renamed = data(await call('rename_attachment', { attachment_id: note.attachment.id, name: 'lista.md' }))
    expect(renamed).toMatchObject({ renamed: true, attachment: { id: note.attachment.id, name: 'lista.md' } })
    expect(text(await call('read_page', { page_id: doc.page_id }))).toContain(`lista.md (${note.attachment.id}`)

    // To another board: the labels of the old one come off.
    await call('move_card', { card_id: card.card_id, column_id: other.columns[1]!.id })
    expect((await client.get(`/api/cards/${card.card_id}`)).body).toMatchObject({ board: { id: other.boardId }, labels: [] })

    // Deleting goes to the trash.
    const gone = data(await call('delete_attachment', { attachment_id: image.attachment.id }))
    expect(gone).toEqual({ deleted: true, trash_id: expect.any(String) })
    data(await call('delete_page', { page_id: sub.page_id }))
    const trash = (await client.get(`/api/workspaces/${workspaceId}/trash`)).body as Array<{ kind: string; title: string }>
    expect(trash.map((t) => `${t.kind}:${t.title}`).sort()).toEqual(['attachment:plano.png', 'page:Anexo'])

    // The history says what moved where; the person undoes everything the agent did since the move.
    const history = (await client.get(`/api/cards/${card.card_id}/history`)).body as Array<{ id: string; kind: string; meta: Record<string, unknown> }>
    const move = history.find((e) => e.kind === 'card.moved')!
    expect(move.meta).toMatchObject({ labels: ['Urgente'], labelIds: [label.body.id] })
    expect(String(move.meta.to)).toContain('›')
    const pageHistory = (await client.get(`/api/pages/${doc.page_id}/history`)).body as Array<{ kind: string; meta: Record<string, unknown> }>
    expect(pageHistory.find((e) => e.kind === 'attachment.moved')!.meta).toMatchObject({ name: 'notas.md', from: 'Mudanza', to: 'Guía' })
    // From its first upload on (the history lists the newest first).
    const undone = await client.post('/api/history/undo', { since: history.findLast((e) => e.kind === 'attachment.created')!.id })
    expect(undone.status).toBe(200)
    expect(undone.body).toMatchObject({ applied: true, failed: 0, skipped: 0 })
    const back = await client.get(`/api/cards/${card.card_id}`)
    expect(back.body).toMatchObject({ board: { id: boardId }, column: { id: columns[0]!.id } })
    expect(back.body.labels.map((l: { id: string }) => l.id)).toEqual([label.body.id])
    expect(back.body.attachmentList).toEqual([])
    // The files it uploaded go to the trash; the page it deleted comes back.
    expect((await client.get(`/api/pages/${doc.page_id}`)).body).toMatchObject({ attachments: [], children: [{ id: sub.page_id }] })
    const left = (await client.get(`/api/workspaces/${workspaceId}/trash`)).body as Array<{ kind: string; title: string }>
    expect(left.map((t) => `${t.kind}:${t.title}`).sort()).toEqual(['attachment:notas.md', 'attachment:plano.png'])
  })

  it('finds archived cards only when asked to, and says they are archived', async () => {
    const { client, workspaceId } = await signUp(h)
    const { columns } = await seedBoard(client, workspaceId)
    const card = await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Factura de octubre' })
    await client.post(`/api/cards/${card.body.id}/archive`)
    const mcp = await connect((await createToken(client, workspaceId, ['tasks:read'])).token)
    expect(data(await mcp.callTool({ name: 'search', arguments: { query: 'factura', type: 'cards' } }))).toEqual([])
    const found = data(await mcp.callTool({ name: 'search', arguments: { query: 'factura', type: 'cards', include_archived: true } }))
    expect(found).toEqual([expect.objectContaining({ id: card.body.id, archived: true })])
  })

  it('takes due dates as the day they name, and refuses free text instead of guessing a day', async () => {
    const { client, workspaceId } = await signUp(h)
    const { columns } = await seedBoard(client, workspaceId)
    const mcp = await connect((await createToken(client, workspaceId, ['tasks:write'])).token)
    const card = data(await mcp.callTool({ name: 'create_card', arguments: { column_id: columns[0]!.id, title: 'Llamar', due_date: '2026-11-17T23:30-05:00' } }))
    expect(data(await mcp.callTool({ name: 'get_card', arguments: { card_id: card.card_id } })).due).toBe('2026-11-17T12:00:00.000Z')

    // "12" used to become 2001-12-01, without a word.
    for (const due_date of ['12', '1', '0000-01-01', 'next friday']) {
      const refused = await mcp.callTool({ name: 'update_card', arguments: { card_id: card.card_id, due_date } })
      expect(refused.isError, due_date).toBe(true)
      expect(text(refused), due_date).toContain('YYYY-MM-DD')
    }
    expect(data(await mcp.callTool({ name: 'get_card', arguments: { card_id: card.card_id } })).due).toBe('2026-11-17T12:00:00.000Z')
  })

  it('asks for base_version to replace a page or a card description, and appends and renames without it', async () => {
    const { client, workspaceId } = await signUp(h)
    const { projectId, columns } = await seedBoard(client, workspaceId)
    const mcp = await connect((await createToken(client, workspaceId, ['tasks:read', 'tasks:write', 'docs:read', 'docs:write'])).token)
    const page = data(await mcp.callTool({ name: 'create_page', arguments: { project_id: projectId, title: 'Acta', content: 'Primera versión' } }))

    // Without the version read, nothing is replaced, not even the title sent with it, and the agent is told what to do.
    const blind = await mcp.callTool({ name: 'update_page', arguments: { page_id: page.page_id, content: 'Pisada' } })
    expect(blind.isError).toBe(true)
    expect(text(blind)).toContain('base_version is required to replace the content: call read_page first')
    const blindTitled = await mcp.callTool({ name: 'update_page', arguments: { page_id: page.page_id, title: 'Otra', content: 'Pisada', mode: 'replace' } })
    expect(blindTitled.isError).toBe(true)
    expect(text(blindTitled)).toContain('base_version is required to replace the content')
    // Emptying a page is replacing it too.
    expect(text(await mcp.callTool({ name: 'update_page', arguments: { page_id: page.page_id, content: '' } }))).toContain('base_version is required')
    expect((await client.get(`/api/pages/${page.page_id}`)).body).toMatchObject({ title: 'Acta', content: 'Primera versión', version: 1 })

    // With it, the content is replaced; with an older one, the agent learns the current version.
    expect(data(await mcp.callTool({ name: 'update_page', arguments: { page_id: page.page_id, content: 'Segunda versión', base_version: 1 } })).version).toBe(2)
    const stalePage = await mcp.callTool({ name: 'update_page', arguments: { page_id: page.page_id, content: 'Tarde', base_version: 1 } })
    expect(stalePage.isError).toBe(true)
    expect(text(stalePage)).toContain('This page was modified since you loaded it (current version: 2). Read it again and redo your change')

    // Appending, renaming and the icon need no version.
    expect(data(await mcp.callTool({ name: 'update_page', arguments: { page_id: page.page_id, content: 'Anexo', mode: 'append' } })).version).toBe(3)
    expect((await mcp.callTool({ name: 'update_page', arguments: { page_id: page.page_id, title: 'Acta final', icon: '📝' } })).isError).toBeFalsy()
    expect((await client.get(`/api/pages/${page.page_id}`)).body).toMatchObject({ title: 'Acta final', icon: '📝', content: 'Segunda versión\n\nAnexo', version: 3 })

    // A card description works the same way, with get_card.
    const card = data(await mcp.callTool({ name: 'create_card', arguments: { column_id: columns[0]!.id, title: 'Revisar', description: 'Original' } }))
    const blindCard = await mcp.callTool({ name: 'update_card', arguments: { card_id: card.card_id, title: 'Cambiada', description: 'Pisada' } })
    expect(blindCard.isError).toBe(true)
    expect(text(blindCard)).toContain('base_version is required to change the description: call get_card first')
    expect(text(await mcp.callTool({ name: 'update_card', arguments: { card_id: card.card_id, description: '' } }))).toContain('base_version is required')
    expect(data(await mcp.callTool({ name: 'get_card', arguments: { card_id: card.card_id } }))).toMatchObject({ title: 'Revisar', description: 'Original', version: 1 })
    expect(data(await mcp.callTool({ name: 'update_card', arguments: { card_id: card.card_id, description: 'Nueva', base_version: 1 } })).version).toBe(2)
    const staleCard = await mcp.callTool({ name: 'update_card', arguments: { card_id: card.card_id, description: 'Tarde', base_version: 1 } })
    expect(staleCard.isError).toBe(true)
    expect(text(staleCard)).toContain('This card was modified since you loaded it (current version: 2). Read it again and redo your change')
    // Its title and due date change without a version.
    expect((await mcp.callTool({ name: 'update_card', arguments: { card_id: card.card_id, title: 'Revisada', due_date: '2026-12-31' } })).isError).toBeFalsy()
    expect(data(await mcp.callTool({ name: 'get_card', arguments: { card_id: card.card_id } }))).toMatchObject({ title: 'Revisada', description: 'Nueva', version: 2 })
  })

  it('refuses to append past what a page holds, and leaves the page as it was', async () => {
    const { client, workspaceId } = await signUp(h)
    const { projectId } = await seedBoard(client, workspaceId)
    const mcp = await connect((await createToken(client, workspaceId, ['docs:write'])).token)
    const page = data(await mcp.callTool({ name: 'create_page', arguments: { project_id: projectId, title: 'Registro', content: 'a'.repeat(150_000) } }))

    // Each part fits on its own; together they would be a page nobody could save from the editor.
    const tooMuch = await mcp.callTool({ name: 'update_page', arguments: { page_id: page.page_id, content: 'b'.repeat(60_000), mode: 'append' } })
    expect(tooMuch.isError).toBe(true)
    expect(text(tooMuch)).toContain('210002 characters long, over the limit of 200000')
    expect(text(tooMuch)).toContain('at most 49998 more fit')
    const kept = await client.get(`/api/pages/${page.page_id}`)
    expect(kept.body).toMatchObject({ version: 1 })
    expect(kept.body.content).toHaveLength(150_000)

    // Up to the limit, exactly, still goes in.
    const fits = data(await mcp.callTool({ name: 'update_page', arguments: { page_id: page.page_id, content: 'b'.repeat(49_998), mode: 'append' } }))
    expect(fits.version).toBe(2)
    expect((await client.get(`/api/pages/${page.page_id}`)).body.content).toHaveLength(200_000)
    const full = await mcp.callTool({ name: 'update_page', arguments: { page_id: page.page_id, content: 'c', mode: 'append' } })
    expect(full.isError).toBe(true)
    expect(text(full)).toContain('at most 0 more fit')
  })

  it('counts an emoji as one character when appending, as the limit of a page does', async () => {
    const { client, workspaceId } = await signUp(h)
    const { projectId } = await seedBoard(client, workspaceId)
    const mcp = await connect((await createToken(client, workspaceId, ['docs:write'])).token)
    // 100,000 emoji: 100,000 characters, though 200,000 UTF-16 units.
    const page = data(await mcp.callTool({ name: 'create_page', arguments: { project_id: projectId, title: 'Emoji', content: '🦤'.repeat(100_000) } }))
    const more = await mcp.callTool({ name: 'update_page', arguments: { page_id: page.page_id, content: 'Y algo más', mode: 'append' } })
    expect(more.isError, text(more)).toBeFalsy()
    expect(data(more).version).toBe(2)
    // Over the limit, it is said in characters too.
    const over = await mcp.callTool({ name: 'update_page', arguments: { page_id: page.page_id, content: '🦤'.repeat(99_990), mode: 'append' } })
    expect(over.isError).toBe(true)
    expect(text(over)).toContain(`${100_012 + 2 + 99_990} characters long, over the limit of 200000`)
    expect(text(over)).toContain('at most 99986 more fit')
  })

  it('takes a card description as long as the app does, and refuses a longer one without touching the card', async () => {
    const { client, workspaceId } = await signUp(h)
    const { columns } = await seedBoard(client, workspaceId)
    const mcp = await connect((await createToken(client, workspaceId, ['tasks:read', 'tasks:write'])).token)
    // As a card copied from Trello with its comments: lines of Markdown, letters from other scripts included.
    // The limit counts characters, so an emoji is one, as for a person, though it takes two UTF-16 units.
    const characters = (text: string) => [...text].length
    const markdown = (who: string, length: number) => {
      const line = `- **${who}**: comentario copiado de Trello — ñandú, 日本 🦤\n`
      const lines = line.repeat(Math.floor(length / characters(line)))
      return lines + '.'.repeat(length - characters(lines))
    }
    const first = markdown('Ana', MAX_MARKDOWN)
    const second = markdown('Luis', MAX_MARKDOWN)
    expect([characters(first), characters(second)]).toEqual([200_000, 200_000])
    expect(first.length).toBeGreaterThan(200_000)

    const card = data(await mcp.callTool({ name: 'create_card', arguments: { column_id: columns[0]!.id, title: 'Copiada de Trello', description: first } }))
    const updated = data(await mcp.callTool({ name: 'update_card', arguments: { card_id: card.card_id, description: second, base_version: 1 } }))
    expect(updated.version).toBe(2)
    expect(data(await mcp.callTool({ name: 'get_card', arguments: { card_id: card.card_id } })).description).toBe(second)

    // One character more is refused, on create and on update, saying the limit.
    const tooLong = await mcp.callTool({ name: 'create_card', arguments: { column_id: columns[0]!.id, title: 'Demasiado larga', description: `${first}!` } })
    expect(tooLong.isError).toBe(true)
    expect(text(tooLong)).toContain('200000')
    const refused = await mcp.callTool({ name: 'update_card', arguments: { card_id: card.card_id, description: `${second}!`, base_version: 2 } })
    expect(refused.isError).toBe(true)
    expect(text(refused)).toContain('200000')
    const board = data(await mcp.callTool({ name: 'get_board', arguments: { board_id: (await client.get(`/api/cards/${card.card_id}`)).body.boardId } }))
    expect(JSON.stringify(board)).not.toContain('Demasiado larga')

    // The app has it whole, its history keeps both versions whole, and the export carries it.
    const kept = await client.get(`/api/cards/${card.card_id}`)
    expect(kept.body).toMatchObject({ version: 2 })
    expect(kept.body.description).toBe(second)
    const history = ((await client.get(`/api/cards/${card.card_id}/history`)).body as HistoryEntryDTO[]).filter((e) => e.kind === 'card.description')
    expect(history).toHaveLength(2)
    const versions = await Promise.all(history.map(async (e) => (await client.get(`/api/history/${e.id}`)).body))
    expect(versions.map((v) => [v.before, v.after])).toEqual([
      [first, second],
      ['', first],
    ])
    const res = await h.app.request('/api/export', { headers: { Cookie: client.cookie, Origin: ORIGIN } })
    expect(res.status).toBe(200)
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()))
    const tasks = Object.entries(files).find(([name]) => name.endsWith('/tasks.json'))!
    const exported = JSON.parse(strFromU8(tasks[1])).projects[0].boards[0].columns[0].cards
    expect(exported.find((c: { title: string }) => c.title === 'Copiada de Trello').description).toBe(second)
  })

  it('reports permission errors as tool errors', async () => {
    const { client, workspaceId } = await signUp(h)
    const { columns } = await seedBoard(client, workspaceId)
    const stranger = await signUp(h)
    const mcp = await connect((await createToken(stranger.client, stranger.workspaceId, ['tasks:write'])).token)
    const res = await mcp.callTool({ name: 'create_card', arguments: { column_id: columns[0]!.id, title: 'Intrusión' } })
    expect(res.isError).toBe(true)
    expect(text(res)).toMatch(/not found/i)
  })
})

describe('realtime', () => {
  it('broadcasts agent changes to workspace subscribers', async () => {
    const { client, workspaceId } = await signUp(h)
    const { columns } = await seedBoard(client, workspaceId)
    const received: Array<{ action: string; actor: { kind: string } }> = []
    const unsubscribe = h.bus.subscribe(workspaceId, (e) => received.push(e))
    const mcp = await connect((await createToken(client, workspaceId, ['tasks:write'])).token)
    await mcp.callTool({ name: 'create_card', arguments: { column_id: columns[0]!.id, title: 'En directo' } })
    await new Promise((r) => setTimeout(r, 300))
    unsubscribe()
    expect(received).toEqual(expect.arrayContaining([expect.objectContaining({ action: 'card.created', actor: expect.objectContaining({ kind: 'agent' }) })]))
  })
})
