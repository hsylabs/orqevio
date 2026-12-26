import { Client as McpClient } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { strFromU8, unzipSync } from 'fflate'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { type Harness, ORIGIN, createHarness, signUp } from './harness'

let h: Harness
beforeAll(async () => {
  h = await createHarness()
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
  return client
}
const data = (result: unknown) => JSON.parse((result as { content: Array<{ text: string }> }).content[0]!.text)

describe('a project marked as general documentation', () => {
  it('is a project like any other with a mark, which people and agents can set and see', async () => {
    const { client, workspaceId } = await signUp(h)
    const projects = `/api/workspaces/${workspaceId}/projects`
    const plain = (await client.post(projects, { name: 'Lanzamiento' })).body
    expect(plain.documentation).toBe(false)
    const docs = (await client.post(projects, { name: 'Manual', documentation: true })).body
    expect(docs.documentation).toBe(true)
    const listed = async () => (await client.get(`/api/workspaces/${workspaceId}/overview`)).body.projects as Array<{ id: string; documentation: boolean; position: string }>
    expect((await listed()).map((p) => p.documentation)).toEqual([false, true])

    // Marked and unmarked, it keeps its name, its place and what it holds.
    const page = (await client.post(`/api/projects/${plain.id}/pages`, { title: 'Normas' })).body
    const marked = (await client.patch(`/api/projects/${plain.id}`, { documentation: true })).body
    expect(marked).toMatchObject({ documentation: true, name: 'Lanzamiento', position: plain.position })
    expect((await client.get(`/api/pages/${page.id}`)).status).toBe(200)
    // Anything else changed leaves the mark as it is.
    expect((await client.patch(`/api/projects/${plain.id}`, { name: 'Normas de la casa' })).body.documentation).toBe(true)
    expect((await client.patch(`/api/projects/${plain.id}`, { documentation: false })).body.documentation).toBe(false)
    expect((await client.patch(`/api/projects/${plain.id}`, { documentation: 'yes' })).status).toBe(400)

    // Deleted and brought back, the mark comes with it.
    const { trashId } = (await client.del(`/api/projects/${docs.id}`)).body
    expect((await client.post(`/api/trash/${trashId}/restore`)).status).toBe(200)
    expect((await listed()).find((p) => p.id === docs.id)?.documentation).toBe(true)

    // The export says which ones are.
    const res = await h.app.request('/api/export', { headers: { Cookie: client.cookie, Origin: ORIGIN } })
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()))
    const tasks = Object.entries(files).find(([name]) => name.endsWith('/tasks.json'))!
    expect(JSON.parse(strFromU8(tasks[1])).projects.find((p: { name: string }) => p.name === 'Manual').documentation).toBe(true)

    // Agents create them and see the mark; other projects answer as before.
    const token = (await client.post('/api/tokens', { name: 'Claude', workspaceId, scopes: ['docs:write'], expiresInDays: 30 })).body.token as string
    const mcp = await connect(token)
    const made = data(await mcp.callTool({ name: 'create_project', arguments: { name: 'Guías', documentation: true } }))
    const seen = data(await mcp.callTool({ name: 'list_projects', arguments: {} })).projects as Array<{ id: string; documentation?: boolean }>
    expect(seen.find((p) => p.id === made.project_id)?.documentation).toBe(true)
    expect(seen.find((p) => p.id === plain.id)).not.toHaveProperty('documentation')
    await mcp.close()
  })
})
