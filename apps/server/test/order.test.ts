import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Client, type Harness, createHarness, signUp } from './harness'

// Projects among the workspace's, and boards among their project's, put in order by hand: as the
// sidebar, the project page and Home show them.

let h: Harness
beforeAll(async () => {
  h = await createHarness()
})
afterAll(async () => h.close())

type Overview = { projects: Array<{ name: string; boards: Array<{ name: string }> }> }
const order = async (client: Client, workspaceId: string) =>
  ((await client.get(`/api/workspaces/${workspaceId}/overview`)).body as Overview).projects.map((p) => `${p.name}: ${p.boards.map((b) => b.name).join(', ')}`)
const actions = async (client: Client, workspaceId: string) => ((await client.get(`/api/workspaces/${workspaceId}/activity`)).body as Array<{ action: string; summary: string }>).map((a) => `${a.action} ${a.summary}`)

describe('order by hand', () => {
  it('puts a project in another place among the workspace’s, and a board among its project’s', async () => {
    const { client, workspaceId } = await signUp(h, 'Orden')
    const project = async (name: string) => (await client.post(`/api/workspaces/${workspaceId}/projects`, { name })).body.id as string
    const [casa, , viajes] = [await project('Casa'), await project('Trabajo'), await project('Viajes')]
    const board = async (name: string) => (await client.post(`/api/projects/${casa}/boards`, { name })).body.id as string
    const [obras, , jardin] = [await board('Obras'), await board('Compras'), await board('Jardín')]

    // A project first.
    expect((await client.patch(`/api/projects/${viajes}`, { index: 0 })).status).toBe(200)
    expect(await order(client, workspaceId)).toEqual(['Viajes: ', 'Casa: Obras, Compras, Jardín', 'Trabajo: '])
    // A board last, and one first; renamed, a board or a project is just renamed.
    expect((await client.patch(`/api/boards/${obras}`, { index: 2 })).status).toBe(204)
    expect((await client.patch(`/api/boards/${jardin}`, { index: 0 })).status).toBe(204)
    expect(await order(client, workspaceId)).toEqual(['Viajes: ', 'Casa: Jardín, Compras, Obras', 'Trabajo: '])
    expect((await client.patch(`/api/boards/${obras}`, { name: 'Reformas' })).status).toBe(204)
    expect((await client.patch(`/api/projects/${casa}`, { name: 'Hogar' })).status).toBe(200)
    expect(await order(client, workspaceId)).toEqual(['Viajes: ', 'Hogar: Jardín, Compras, Reformas', 'Trabajo: '])

    // The activity says it was put in order, or renamed.
    expect((await actions(client, workspaceId)).slice(0, 5)).toEqual(['project.updated Hogar', 'board.updated Reformas', 'board.reordered Jardín', 'board.reordered Obras', 'project.reordered Viajes'])

    // Past the end, it goes last; a place that isn't one is refused.
    expect((await client.patch(`/api/projects/${viajes}`, { index: 50 })).status).toBe(200)
    expect((await order(client, workspaceId)).at(-1)).toBe('Viajes: ')
    expect((await client.patch(`/api/projects/${viajes}`, { index: -1 })).status).toBe(400)
    expect((await client.patch(`/api/boards/${obras}`, { index: 1.5 })).status).toBe(400)
    expect((await client.patch(`/api/boards/${obras}`, {})).status).toBe(400)
  })

  it('moves a board only with write access to tasks, and nothing of another workspace', async () => {
    const { client, workspaceId } = await signUp(h, 'Permisos de orden')
    const project = (await client.post(`/api/workspaces/${workspaceId}/projects`, { name: 'Casa' })).body.id as string
    const board = (await client.post(`/api/projects/${project}/boards`, { name: 'Obras' })).body.id as string
    await client.post(`/api/projects/${project}/boards`, { name: 'Compras' })
    const token = async (scopes: string[]) => new Client(h, (await client.post('/api/tokens', { name: 'Bot', workspaceId, scopes, expiresInDays: 30 })).body.token)
    expect((await (await token(['tasks:read'])).patch(`/api/boards/${board}`, { index: 1 })).status).toBe(403)
    expect((await (await token(['tasks:read', 'tasks:write'])).patch(`/api/boards/${board}`, { index: 1 })).status).toBe(204)
    expect(await order(client, workspaceId)).toEqual(['Casa: Compras, Obras'])
    const stranger = await signUp(h, 'Ajeno')
    expect((await stranger.client.patch(`/api/boards/${board}`, { index: 0 })).status).toBe(404)
    expect((await stranger.client.patch(`/api/projects/${project}`, { index: 0 })).status).toBe(404)
  })
})
