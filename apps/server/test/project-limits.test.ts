import { Client as McpClient } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Client, type Harness, createHarness, signUp } from './harness'

let h: Harness
let owner: Client
let workspaceId: string
beforeAll(async () => {
  h = await createHarness()
  const signed = await signUp(h)
  owner = signed.client
  workspaceId = signed.workspaceId
})
afterAll(async () => h.close())

async function connect(token: string) {
  const client = new McpClient({ name: 'test', version: '1.0.0' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL('http://localhost:3000/mcp'), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
      fetch: async (url, init) => h.app.request(String(url), init as RequestInit),
    }),
  )
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const result = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: Array<{ text?: string }> }
    const text = result.content[0]?.text ?? ''
    return { error: result.isError === true, text, data: result.isError ? null : JSON.parse(text) }
  }
  return { client, call, tools: async () => (await client.listTools()).tools.map((t) => t.name) }
}

const ALL = ['tasks:read', 'tasks:write', 'docs:read', 'docs:write', 'organize']
async function access(extra: Record<string, unknown> = {}, scopes = ALL) {
  const res = await owner.post('/api/tokens', { name: 'Codex', workspaceId, scopes, expiresInDays: 30, ...extra })
  expect(res.status, JSON.stringify(res.body)).toBe(201)
  return { id: res.body.id as string, token: res.body.token as string, dto: res.body }
}

const made = async (url: string, body: unknown) => {
  const res = await owner.post(url, body)
  expect(res.status, JSON.stringify(res.body)).toBe(201)
  return res.body as { id: string }
}

/** A project with a board (one card, with a checklist, a comment and a file) and a page. */
async function project(name: string, workspace = workspaceId) {
  const { id } = await made(`/api/workspaces/${workspace}/projects`, { name })
  const board = await made(`/api/projects/${id}/boards`, { name: `Tablero ${name}` })
  const full = (await owner.get(`/api/boards/${board.id}`)).body as { columns: Array<{ id: string }> }
  const column = full.columns[0]!.id
  const label = await made(`/api/boards/${board.id}/labels`, { name: `Etiqueta ${name}`, color: 'tomato' })
  const card = await made(`/api/columns/${column}/cards`, { title: `Tarjeta ${name}`, description: `secreto-${name}` })
  const checklist = await made(`/api/cards/${card.id}/checklists`, { title: 'Pasos' })
  const item = await made(`/api/checklists/${checklist.id}/items`, { text: 'Uno' })
  const comment = await made(`/api/cards/${card.id}/comments`, { body: `comentario-${name}` })
  const file = (await owner.upload(`/api/cards/${card.id}/attachments`, 'hola', { name: 'nota.txt', type: 'text/plain' })).body as { id: string }
  const page = await made(`/api/projects/${id}/pages`, { title: `Página ${name}`, content: `secreto-${name}` })
  return { id, name, board: board.id, column, label: label.id, card: card.id, checklist: checklist.id, item: item.id, comment: comment.id, file: file.id, page: page.id }
}

describe('an access limited to some projects', () => {
  it('answers for what is out of reach just as for what is not there', async () => {
    const mine = await project('Igual')
    const other = await project('Distinto')
    const entry = ((await owner.get(`/api/cards/${other.card}/history`)).body as Array<{ id: string }>)[0]!.id
    const linked = await made(`/api/projects/${other.id}/pages`, { title: 'Enlazada' })
    expect((await owner.post(`/api/cards/${mine.card}/pages`, { pageId: linked.id })).status).toBe(204)
    // With every scope, and with only one side of them: a missing scope must not tell either.
    for (const scopes of [ALL, ['tasks:read', 'tasks:write', 'organize'], ['docs:read', 'docs:write', 'organize']]) {
      const api = new Client(h, (await access({ projectIds: [mine.id] }, scopes)).token)
      const cases: Array<[string, (id: string) => string, string, unknown?]> = [
        ['GET', (id) => `/api/attachments/${id}`, other.file],
        ['PATCH', (id) => `/api/attachments/${id}`, other.file, { name: 'no.txt' }],
        ['DELETE', (id) => `/api/attachments/${id}`, other.file],
        ['POST', (id) => `/api/attachments/${id}/move`, other.file, { cardId: mine.card }],
        ['PATCH', (id) => `/api/checklists/${id}`, other.checklist, { title: 'No' }],
        ['DELETE', (id) => `/api/checklists/${id}`, other.checklist],
        ['POST', (id) => `/api/checklists/${id}/items`, other.checklist, { text: 'No' }],
        ['PATCH', (id) => `/api/checklist-items/${id}`, other.item, { done: true }],
        ['DELETE', (id) => `/api/checklist-items/${id}`, other.item],
        ['PATCH', (id) => `/api/comments/${id}`, other.comment, { body: 'No' }],
        ['DELETE', (id) => `/api/comments/${id}`, other.comment],
        ['GET', (id) => `/api/history/${id}`, entry],
        ['POST', () => `/api/cards/${mine.card}/move`, other.column, { index: 0 }],
        ['DELETE', (id) => `/api/cards/${mine.card}/pages/${id}`, linked.id],
      ]
      for (const [method, url, id, body] of cases) {
        const ask = async (target: string) => {
          const res = await api.request(method, url(target), url(target).endsWith(`/cards/${mine.card}/move`) ? { ...(body as object), columnId: target } : body)
          return { status: res.status, body: res.body }
        }
        const missing = '00000000-0000-4000-8000-000000000000'
        expect([scopes.length, method, url(id), await ask(id)]).toEqual([scopes.length, method, url(id), await ask(missing)])
      }
    }
    // The page out of reach stays linked.
    expect(((await owner.get(`/api/cards/${mine.card}`)).body as { pages: Array<{ id: string }> }).pages.map((p) => p.id)).toEqual([linked.id])
  })

  it('keeps no file uploaded to a card that left its reach while it went up', async () => {
    const mine = await project('Subida')
    const other = await project('Destino')
    const api = new Client(h, (await access({ projectIds: [mine.id] })).token)
    let started!: () => void
    let resume!: () => void
    const reached = new Promise<void>((resolve) => (started = resolve))
    const gate = new Promise<void>((resolve) => (resume = resolve))
    let chunk = 0
    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (chunk++ === 0) return controller.enqueue(new TextEncoder().encode('x'.repeat(64)))
        started()
        await gate
        controller.enqueue(new TextEncoder().encode('end'))
        controller.close()
      },
    })
    const upload = api.request('POST', `/api/cards/${mine.card}/attachments`, body, { 'Content-Type': 'text/plain', 'Content-Length': '67', 'X-File-Name': 'late.txt' })
    await reached
    expect((await owner.post(`/api/cards/${mine.card}/move`, { columnId: other.column, index: 0 })).status).toBe(200)
    resume()
    expect((await upload).status).toBe(404)
    const files = ((await owner.get(`/api/cards/${mine.card}`)).body as { attachmentList: Array<{ filename: string }> }).attachmentList
    expect(files.map((f) => f.filename)).toEqual(['nota.txt'])
  })

  it('lists, finds, reads and changes nothing of the others, through MCP or the API', async () => {
    const mine = await project('Propio')
    const other = await project('Ajeno')
    const { token, dto } = await access({ projectIds: [mine.id] })
    expect(dto).toMatchObject({ projectIds: [mine.id], projects: [{ id: mine.id, name: 'Propio' }], createProjects: false })
    const mcp = await connect(token)
    const api = new Client(h, token)

    expect((await mcp.call('list_projects')).data.projects.map((p: { id: string }) => p.id)).toEqual([mine.id])
    expect((await api.get(`/api/workspaces/${workspaceId}/overview`)).body.projects.map((p: { id: string }) => p.id)).toEqual([mine.id])
    for (const query of ['secreto', 'comentario', 'Tarjeta', 'Página']) {
      const found = (await mcp.call('search', { query })).data as Array<{ id: string }>
      expect(found.length).toBeGreaterThan(0)
      expect(found.map((r) => r.id).filter((id) => id === other.card || id === other.page)).toEqual([])
    }
    expect((await mcp.call('get_card', { card_id: mine.card })).error).toBe(false)

    const reads = [`/api/boards/${other.board}`, `/api/boards/${other.board}/archived`, `/api/cards/${other.card}`, `/api/cards/${other.card}/comments`, `/api/cards/${other.card}/history`, `/api/pages/${other.page}`, `/api/pages/${other.page}/history`, `/api/projects/${other.id}/pages`, `/api/attachments/${other.file}`]
    for (const url of reads) expect([url, (await api.get(url)).status]).toEqual([url, 404])
    const history = (await owner.get(`/api/cards/${other.card}/history`)).body as Array<{ id: string }>
    expect((await api.get(`/api/history/${history[0]!.id}`)).status).toBe(404)

    const changes: Array<[string, string, unknown?]> = [
      ['POST', `/api/projects/${other.id}/boards`, { name: 'No' }],
      ['POST', `/api/projects/${other.id}/pages`, { title: 'No' }],
      ['DELETE', `/api/projects/${other.id}`],
      ['PATCH', `/api/boards/${other.board}`, { name: 'No' }],
      ['DELETE', `/api/boards/${other.board}`],
      ['POST', `/api/boards/${other.board}/columns`, { name: 'No' }],
      ['POST', `/api/boards/${other.board}/labels`, { name: 'No', color: 'tomato' }],
      ['PATCH', `/api/columns/${other.column}`, { name: 'No' }],
      ['DELETE', `/api/columns/${other.column}`],
      ['POST', `/api/columns/${other.column}/cards`, { title: 'No' }],
      ['PATCH', `/api/labels/${other.label}`, { name: 'No' }],
      ['DELETE', `/api/labels/${other.label}`],
      ['PATCH', `/api/cards/${other.card}`, { title: 'No' }],
      ['POST', `/api/cards/${other.card}/move`, { columnId: mine.column, index: 0 }],
      ['POST', `/api/cards/${other.card}/archive`],
      ['DELETE', `/api/cards/${other.card}`],
      ['POST', `/api/cards/${other.card}/checklists`, { title: 'No' }],
      ['PATCH', `/api/checklists/${other.checklist}`, { title: 'No' }],
      ['DELETE', `/api/checklists/${other.checklist}`],
      ['POST', `/api/checklists/${other.checklist}/items`, { text: 'No' }],
      ['PATCH', `/api/checklist-items/${other.item}`, { done: true }],
      ['DELETE', `/api/checklist-items/${other.item}`],
      ['POST', `/api/cards/${other.card}/comments`, { body: 'No' }],
      ['PATCH', `/api/comments/${other.comment}`, { body: 'No' }],
      ['DELETE', `/api/comments/${other.comment}`],
      ['POST', `/api/cards/${other.card}/pages`, { pageId: mine.page }],
      ['POST', `/api/cards/${mine.card}/pages`, { pageId: other.page }],
      ['PATCH', `/api/pages/${other.page}`, { title: 'No' }],
      ['DELETE', `/api/pages/${other.page}`],
      ['PATCH', `/api/attachments/${other.file}`, { name: 'no.txt' }],
      ['DELETE', `/api/attachments/${other.file}`],
      // Nothing of its own goes out to another project either.
      ['POST', `/api/cards/${mine.card}/move`, { columnId: other.column, index: 0 }],
      ['PATCH', `/api/boards/${mine.board}`, { projectId: other.id }],
      ['POST', `/api/pages/${mine.page}/move`, { projectId: other.id, parentId: null, index: 0 }],
      ['POST', `/api/pages/${mine.page}/move`, { parentId: other.page, index: 0 }],
      ['POST', `/api/attachments/${mine.file}/move`, { cardId: other.card }],
      ['POST', `/api/attachments/${mine.file}/move`, { pageId: other.page }],
      ['POST', `/api/attachments/${other.file}/move`, { cardId: mine.card }],
    ]
    const before = (await owner.get(`/api/workspaces/${workspaceId}/overview`)).body
    for (const [method, url, body] of changes) {
      const res = await api.request(method, url, body)
      expect([method, url, res.status]).toEqual([method, url, 404])
    }
    expect((await api.upload(`/api/cards/${other.card}/attachments`, 'x')).status).toBe(404)
    expect((await api.upload(`/api/pages/${other.page}/attachments`, 'x')).status).toBe(404)
    for (const [tool, args] of [
      ['get_board', { board_id: other.board }],
      ['get_card', { card_id: other.card }],
      ['read_page', { page_id: other.page }],
      ['update_card', { card_id: other.card, title: 'No' }],
      ['move_card', { card_id: mine.card, column_id: other.column }],
      ['create_page', { project_id: other.id, title: 'No' }],
    ] as const) {
      expect([tool, (await mcp.call(tool, args)).error]).toEqual([tool, true])
    }
    expect((await owner.get(`/api/workspaces/${workspaceId}/overview`)).body).toEqual(before)
    expect((await owner.get(`/api/cards/${other.card}`)).body.title).toBe('Tarjeta Ajeno')
    await mcp.client.close()
  })

  it('is not told about links or earlier places in other projects, and adds no link to them', async () => {
    const mine = await project('Enlaces')
    const other = await project('Fuera')
    const { token } = await access({ projectIds: [mine.id] })
    const api = new Client(h, token)
    // The person links across: a page of the other project to my card, and a card of it from my page.
    expect((await owner.post(`/api/cards/${mine.card}/pages`, { pageId: other.page })).status).toBeLessThan(300)
    const text = `[Fuera](/card/${other.card})`
    const write = async (client: Client, content: string) => {
      const { version } = (await client.get(`/api/pages/${mine.page}`)).body as { version: number }
      return (await client.patch(`/api/pages/${mine.page}`, { content, baseVersion: version })).status
    }
    expect(await write(owner, text)).toBe(200)

    const card = (await api.get(`/api/cards/${mine.card}`)).body
    expect(card.pages).toEqual([])
    expect(card.linkedPages).toBe(0)
    expect(JSON.stringify(card)).not.toContain('Página Fuera')
    expect((await api.get(`/api/pages/${mine.page}`)).body.cards).toEqual([])

    // It can't take away a link to a page it doesn't reach either.
    expect((await api.del(`/api/cards/${mine.card}/pages/${other.page}`)).status).toBe(404)
    expect((await owner.get(`/api/cards/${mine.card}`)).body.pages.map((p: { id: string }) => p.id)).toEqual([other.page])

    // Editing the page keeps the person's link; a new reference to a card outside adds none.
    expect(await write(api, `${text}\n\nmás`)).toBe(200)
    expect((await owner.get(`/api/pages/${mine.page}`)).body.cards.map((c: { id: string }) => c.id)).toEqual([other.card])
    const mentioning = (await api.post(`/api/projects/${mine.id}/pages`, { title: 'Nueva', content: text })).body
    expect((await owner.get(`/api/pages/${mentioning.id}`)).body.cards).toEqual([])

    // A card that came from the other project says nothing of where it was.
    const moved = await made(`/api/columns/${other.column}/cards`, { title: 'Nombre Fuera' })
    await owner.patch(`/api/cards/${moved.id}`, { title: 'Viajera' })
    await made(`/api/boards/${other.board}/labels`, { name: 'x', color: 'tomato' })
    await owner.patch(`/api/cards/${moved.id}`, { labelIds: [other.label] })
    expect((await owner.post(`/api/cards/${moved.id}/move`, { columnId: mine.column, index: 0 })).status).toBe(200)
    const card2 = (await api.get(`/api/cards/${moved.id}`)).body
    for (const gone of ['Tablero Fuera', 'Etiqueta Fuera', 'Nombre Fuera']) expect(JSON.stringify(card2)).not.toContain(gone)
    expect((card2.activity as Array<{ meta: object }>).map((e) => e.meta)).toEqual(card2.activity.map(() => ({})))
    // Under its name of today, not those it had elsewhere.
    expect((card2.activity as Array<{ summary: string }>).map((e) => e.summary)).toEqual(card2.activity.map(() => card2.title))
    // Its history, with what it was elsewhere, is not for this access at all.
    for (const url of [`/api/cards/${moved.id}/history`, `/api/pages/${mine.page}/history`]) {
      expect((await api.get(url)).body.error.code).toBe('history_limited')
    }
    const entry = ((await owner.get(`/api/cards/${moved.id}/history`)).body as Array<{ id: string }>)[0]!
    expect((await api.get(`/api/history/${entry.id}`)).status).toBe(403)
    expect(JSON.stringify((await owner.get(`/api/cards/${moved.id}/history`)).body)).toContain('Tablero Fuera')
  })

  it('reaches the projects it creates, only if it may create them', async () => {
    const mine = await project('Base')
    const maker = await access({ projectIds: [mine.id], createProjects: true })
    const mcp = await connect(maker.token)
    const created = (await mcp.call('create_project', { name: 'Hecho por el agente' })).data.project_id as string
    expect((await mcp.call('list_projects')).data.projects.map((p: { id: string }) => p.id).sort()).toEqual([mine.id, created].sort())
    expect((await new Client(h, maker.token).post(`/api/projects/${created}/pages`, { title: 'Dentro' })).status).toBe(201)
    const listed = (await owner.get('/api/tokens')).body.find((t: { id: string }) => t.id === maker.id)
    expect(listed.projectIds).toEqual([mine.id, created])
    await mcp.client.close()

    const fixed = await access({ projectIds: [mine.id], createProjects: false })
    expect(fixed.dto.createProjects).toBe(false)
    const limited = await connect(fixed.token)
    expect(await limited.tools()).not.toContain('create_project')
    // Through the API too, a limited access creates none unless it was said.
    const untold = await owner.post('/api/tokens', { name: 'x', workspaceId, scopes: ['tasks:write'], expiresInDays: 30, projectIds: [mine.id] })
    expect(untold.body.createProjects).toBe(false)
    expect((await new Client(h, fixed.token).post(`/api/workspaces/${workspaceId}/projects`, { name: 'No' })).status).toBe(403)
    await limited.client.close()
  })

  it('is changed by the person, at once, and sees nothing while its projects are in the trash', async () => {
    const mine = await project('Cambiante')
    const other = await project('Segundo')
    const free = await access()
    expect(free.dto).toMatchObject({ projectIds: null, projects: null, createProjects: true })
    const api = new Client(h, free.token)
    expect((await api.get(`/api/cards/${other.card}`)).status).toBe(200)

    const patched = await owner.patch(`/api/tokens/${free.id}`, { projectIds: [mine.id] })
    expect(patched.status).toBe(200)
    expect(patched.body).toMatchObject({ projectIds: [mine.id], scopes: ALL })
    expect((await api.get(`/api/cards/${other.card}`)).status).toBe(404)

    const { trashId } = (await owner.del(`/api/projects/${mine.id}`)).body
    expect((await api.get(`/api/workspaces/${workspaceId}/overview`)).body.projects).toEqual([])
    expect((await api.get(`/api/workspaces/${workspaceId}/search?q=secreto`)).body).toEqual([])
    const without = (await owner.get('/api/tokens')).body.find((t: { id: string }) => t.id === free.id)
    expect(without).toMatchObject({ projectIds: [mine.id], projects: [] })
    // Saved again as it is, the one in the trash stays chosen, and comes back with it.
    expect((await owner.patch(`/api/tokens/${free.id}`, { projectIds: [mine.id] })).status).toBe(200)
    expect((await owner.post(`/api/trash/${trashId}/restore`)).status).toBe(200)
    expect((await api.get(`/api/cards/${mine.card}`)).status).toBe(200)

    expect((await owner.patch(`/api/tokens/${free.id}`, { projectIds: null })).body.projects).toBeNull()
    expect((await api.get(`/api/cards/${other.card}`)).status).toBe(200)
  })

  it('takes only projects of its workspace, and at least one', async () => {
    const elsewhere = (await owner.post('/api/workspaces', { name: 'Otro' })).body.id as string
    const foreign = await made(`/api/workspaces/${elsewhere}/projects`, { name: 'Lejano' })
    for (const projectIds of [[foreign.id], ['00000000-0000-4000-8000-000000000000'], []]) {
      expect((await owner.post('/api/tokens', { name: 'x', workspaceId, scopes: ['tasks:read'], expiresInDays: 30, projectIds })).status).toBe(400)
    }
    const free = await access()
    expect((await owner.patch(`/api/tokens/${free.id}`, { projectIds: [foreign.id] })).status).toBe(400)
    expect((await new Client(h, free.token).patch(`/api/tokens/${free.id}`, { projectIds: null })).status).toBe(403)
  })
})
