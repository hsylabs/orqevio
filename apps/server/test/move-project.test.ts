import type { HistoryEntryDTO, PageDTO, PageNodeDTO, UndoResultDTO } from '@orqevio/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Client, type Harness, createHarness, signUp } from './harness'

// A board, or a page with its subpages, moved to another project of its workspace: with what it
// holds, said in the activity, and, for a page, in its history, from where it is undone.

let h: Harness
beforeAll(async () => {
  h = await createHarness()
})
afterAll(async () => h.close())

type Overview = { projects: Array<{ id: string; name: string; boards: Array<{ id: string; name: string }> }> }
const boardsIn = async (client: Client, workspaceId: string) =>
  ((await client.get(`/api/workspaces/${workspaceId}/overview`)).body as Overview).projects.map((p) => `${p.name}: ${p.boards.map((b) => b.name).join(', ')}`)
/** A project's pages, by title, each after the page it is under: «Notas < Plan». */
const tree = async (client: Client, projectId: string) => {
  const nodes = (await client.get(`/api/projects/${projectId}/pages`)).body as PageNodeDTO[]
  const title = (id: string | null) => nodes.find((n) => n.id === id)?.title
  return nodes.map((n) => (n.parentId ? `${n.title} < ${title(n.parentId)}` : n.title)).sort()
}
const activity = async (client: Client, workspaceId: string) =>
  ((await client.get(`/api/workspaces/${workspaceId}/activity`)).body as Array<{ action: string; summary: string; meta: Record<string, unknown> }>)[0]

async function setup(name: string) {
  const { client, workspaceId } = await signUp(h, name)
  const project = async (projectName: string) => (await client.post(`/api/workspaces/${workspaceId}/projects`, { name: projectName })).body.id as string
  const token = async (scopes: string[]) => new Client(h, (await client.post('/api/tokens', { name: 'Bot', workspaceId, scopes, expiresInDays: 30 })).body.token)
  return { client, workspaceId, casa: await project('Casa'), trabajo: await project('Trabajo'), token }
}

describe('a board to another project', () => {
  it('goes with its columns, cards and labels, last there unless told where, and the activity says from where to where', async () => {
    const { client, workspaceId, casa, trabajo } = await setup('Tablero a otro proyecto')
    const board = (await client.post(`/api/projects/${casa}/boards`, { name: 'Obras' })).body.id as string
    await client.post(`/api/projects/${trabajo}/boards`, { name: 'Clientes' })
    await client.post(`/api/projects/${trabajo}/boards`, { name: 'Facturas' })
    const { columns } = (await client.get(`/api/boards/${board}`)).body as { columns: Array<{ id: string }> }
    const label = (await client.post(`/api/boards/${board}/labels`, { name: 'Urgente', color: 'amber' })).body.id as string
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Pintar' })).body.id as string
    await client.patch(`/api/cards/${card}`, { labelIds: [label] })

    expect((await client.patch(`/api/boards/${board}`, { projectId: trabajo })).status).toBe(204)
    expect(await boardsIn(client, workspaceId)).toEqual(['Casa: ', 'Trabajo: Clientes, Facturas, Obras'])
    const moved = (await client.get(`/api/boards/${board}`)).body as { project: { id: string }; columns: unknown[]; cards: Array<{ id: string; labelIds: string[] }>; labels: Array<{ id: string }> }
    expect(moved.project.id).toBe(trabajo)
    expect(moved.columns).toHaveLength(columns.length)
    expect(moved.cards).toEqual([expect.objectContaining({ id: card, labelIds: [label] })])
    expect(moved.labels.map((l) => l.id)).toEqual([label])
    expect(await activity(client, workspaceId)).toMatchObject({ action: 'board.moved', summary: 'Obras', meta: { from: 'Casa', to: 'Trabajo' } })

    // Back, to the place asked for; within its project, only put in order.
    expect((await client.patch(`/api/boards/${board}`, { projectId: casa, index: 0 })).status).toBe(204)
    await client.post(`/api/projects/${casa}/boards`, { name: 'Compras' })
    expect((await client.patch(`/api/boards/${board}`, { projectId: casa, index: 1 })).status).toBe(204)
    expect(await boardsIn(client, workspaceId)).toEqual(['Casa: Compras, Obras', 'Trabajo: Clientes, Facturas'])
    expect((await activity(client, workspaceId))?.action).toBe('board.reordered')
    // Sent where it already is, with nothing else: nothing changes, and the activity says nothing.
    const latest = (await activity(client, workspaceId))!
    expect((await client.patch(`/api/boards/${board}`, { projectId: casa })).status).toBe(204)
    expect(await activity(client, workspaceId)).toEqual(latest)
  })

  it('never leaves its workspace, and asks agents to be allowed to delete and move', async () => {
    const { client, casa, trabajo, token } = await setup('Tablero, permisos')
    const board = (await client.post(`/api/projects/${casa}/boards`, { name: 'Obras' })).body.id as string
    const stranger = await setup('Tablero, ajeno')
    expect((await client.patch(`/api/boards/${board}`, { projectId: stranger.casa })).status).toBe(400)
    expect((await client.patch(`/api/boards/${board}`, { projectId: '00000000-0000-4000-8000-000000000000' })).status).toBe(400)
    expect((await stranger.client.patch(`/api/boards/${board}`, { projectId: stranger.trabajo })).status).toBe(404)

    expect((await (await token(['tasks:read', 'tasks:write'])).patch(`/api/boards/${board}`, { projectId: trabajo })).status).toBe(403)
    // Without moving, the same agent still puts it in order.
    expect((await (await token(['tasks:read', 'tasks:write'])).patch(`/api/boards/${board}`, { projectId: casa, index: 0 })).status).toBe(204)
    expect((await (await token(['tasks:read', 'tasks:write', 'organize'])).patch(`/api/boards/${board}`, { projectId: trabajo })).status).toBe(204)
  })
})

describe('a page to another project', () => {
  it('goes with its subpages, attachments and links, to the top or under a page there, and is undone from its history', async () => {
    const { client, workspaceId, casa, trabajo } = await setup('Página a otro proyecto')
    const page = async (projectId: string, title: string, parentId?: string) => (await client.post(`/api/projects/${projectId}/pages`, { title, ...(parentId && { parentId }) })).body.id as string
    const plan = await page(casa, 'Plan')
    const notas = await page(casa, 'Notas', plan)
    const detalle = await page(casa, 'Detalle', notas)
    await page(casa, 'Otra')
    const informe = await page(trabajo, 'Informe')
    await client.upload(`/api/pages/${notas}/attachments`, 'hola', { name: 'nota.txt' })
    const board = (await client.post(`/api/projects/${casa}/boards`, { name: 'Obras' })).body.id as string
    const { columns } = (await client.get(`/api/boards/${board}`)).body as { columns: Array<{ id: string }> }
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Pintar' })).body.id as string
    expect((await client.post(`/api/cards/${card}/pages`, { pageId: notas })).status).toBeLessThan(300)

    // Under a page of the other project.
    expect((await client.post(`/api/pages/${plan}/move`, { parentId: informe, projectId: trabajo, index: 0 })).status).toBeLessThan(300)
    expect(await tree(client, casa)).toEqual(['Otra'])
    expect(await tree(client, trabajo)).toEqual(['Detalle < Notas', 'Informe', 'Notas < Plan', 'Plan < Informe'])
    const moved = (await client.get(`/api/pages/${notas}`)).body as PageDTO
    expect(moved.project.id).toBe(trabajo)
    expect(moved.breadcrumbs.map((b) => b.title)).toEqual(['Informe', 'Plan'])
    expect(moved.attachments.map((a) => a.filename)).toEqual(['nota.txt'])
    expect(moved.cards.map((c) => c.id)).toEqual([card])
    expect(((await client.get(`/api/pages/${detalle}`)).body as PageDTO).project.id).toBe(trabajo)
    expect(await activity(client, workspaceId)).toMatchObject({ action: 'page.moved', summary: 'Plan', meta: { from: 'Casa', to: 'Trabajo' } })
    const entry = ((await client.get(`/api/pages/${plan}/history`)).body as HistoryEntryDTO[]).find((e) => e.kind === 'page.moved')!
    expect(entry.meta).toMatchObject({ from: null, to: 'Informe', fromProject: 'Casa', toProject: 'Trabajo' })

    // Undone: back at the top of its old project, with its subpages.
    const undone = (await client.post('/api/history/undo', { ids: [entry.id] })).body as UndoResultDTO
    expect(undone.undone).toBe(1)
    expect(await tree(client, casa)).toEqual(['Detalle < Notas', 'Notas < Plan', 'Otra', 'Plan'])
    expect(await tree(client, trabajo)).toEqual(['Informe'])

    // To the top of the other project.
    expect((await client.post(`/api/pages/${notas}/move`, { parentId: null, projectId: trabajo, index: 0 })).status).toBeLessThan(300)
    expect(await tree(client, trabajo)).toEqual(['Detalle < Notas', 'Informe', 'Notas'])
    expect(((await client.get(`/api/pages/${notas}`)).body as PageDTO).parentId).toBeNull()
  })

  it('undoes a subpage’s own earlier move after its parent went to another project, alone or with the parent’s', async () => {
    const { client, casa, trabajo } = await setup('Deshacer bajo un padre movido')
    const page = async (title: string) => (await client.post(`/api/projects/${casa}/pages`, { title })).body.id as string
    const move = async (id: string, body: Record<string, unknown>) => expect((await client.post(`/api/pages/${id}/move`, { index: 0, ...body })).status).toBeLessThan(300)
    const moved = async (id: string) => ((await client.get(`/api/pages/${id}/history`)).body as HistoryEntryDTO[]).find((e) => e.kind === 'page.moved')!
    const undo = async (ids: string[]) => (await client.post('/api/history/undo', { ids })).body as UndoResultDTO

    // Alone: under «A» in Casa; «A» goes to Trabajo, taking it along; undoing its own move puts it
    // back at the top of Casa, with no conflict.
    const [a, b] = [await page('A'), await page('B')]
    await move(b, { parentId: a })
    await move(a, { parentId: null, projectId: trabajo })
    const alone = await undo([(await moved(b)).id])
    expect(alone).toMatchObject({ applied: true, undone: 1 })
    expect(await tree(client, casa)).toEqual(['B'])
    expect(await tree(client, trabajo)).toEqual(['A'])

    // With the parent's move, newest first: both go back to Casa.
    const [c, d] = [await page('C'), await page('D')]
    await move(d, { parentId: c })
    await move(c, { parentId: null, projectId: trabajo })
    const both = await undo([(await moved(c)).id, (await moved(d)).id])
    expect(both).toMatchObject({ applied: true, undone: 2 })
    expect(await tree(client, casa)).toEqual(['B', 'C', 'D'])
    expect(await tree(client, trabajo)).toEqual(['A'])

    // Out from under «E»; then «E» goes to Trabajo: undoing that puts it back under «E», there.
    const [e, f] = [await page('E'), await page('F')]
    await move(f, { parentId: e })
    await move(f, { parentId: null })
    await move(e, { parentId: null, projectId: trabajo })
    expect(await undo([(await moved(f)).id])).toMatchObject({ applied: true, undone: 1 })
    expect(await tree(client, trabajo)).toEqual(['A', 'E', 'F < E'])
  })

  it('needs the project of the page it goes under, never its own family, never another workspace, and the right to move for agents', async () => {
    const { client, casa, trabajo, token } = await setup('Página, límites')
    const page = async (projectId: string, title: string, parentId?: string) => (await client.post(`/api/projects/${projectId}/pages`, { title, ...(parentId && { parentId }) })).body.id as string
    const plan = await page(casa, 'Plan')
    const notas = await page(casa, 'Notas', plan)
    const informe = await page(trabajo, 'Informe')
    // A parent in another project, without saying so, or saying another one.
    expect((await client.post(`/api/pages/${plan}/move`, { parentId: informe, index: 0 })).status).toBe(400)
    expect((await client.post(`/api/pages/${plan}/move`, { parentId: informe, projectId: casa, index: 0 })).status).toBe(400)
    // Inside itself, in any project.
    expect((await client.post(`/api/pages/${plan}/move`, { parentId: notas, projectId: casa, index: 0 })).status).toBe(400)
    const stranger = await setup('Página, ajeno')
    expect((await client.post(`/api/pages/${plan}/move`, { parentId: null, projectId: stranger.casa, index: 0 })).status).toBe(400)

    const writer = await token(['docs:read', 'docs:write'])
    const refused = await writer.post(`/api/pages/${plan}/move`, { parentId: null, projectId: trabajo, index: 0 })
    expect(refused.status, JSON.stringify(refused.body)).toBe(403)
    // In its own project, the same agent moves it as before.
    expect((await writer.post(`/api/pages/${notas}/move`, { parentId: null, projectId: casa, index: 0 })).status).toBeLessThan(300)
    expect((await (await token(['docs:read', 'docs:write', 'organize'])).post(`/api/pages/${plan}/move`, { parentId: null, projectId: trabajo, index: 0 })).status).toBeLessThan(300)
    expect(await tree(client, trabajo)).toEqual(['Informe', 'Plan'])
    expect(await tree(client, casa)).toEqual(['Notas'])
  })
})
