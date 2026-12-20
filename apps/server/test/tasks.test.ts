import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Client, type Harness, createHarness, seedBoard, signUp } from './harness'

let h: Harness
beforeAll(async () => {
  h = await createHarness()
})
afterAll(async () => h.close())

describe('boards and cards', () => {
  it('creates boards with default columns and orders cards', async () => {
    const { client, workspaceId } = await signUp(h)
    const { boardId, columns } = await seedBoard(client, workspaceId)
    expect(columns.map((c) => c.name)).toEqual(['To do', 'In progress', 'Done'])
    const todo = columns[0]!.id
    const a = await client.post(`/api/columns/${todo}/cards`, { title: 'A' })
    const b = await client.post(`/api/columns/${todo}/cards`, { title: 'B' })
    const top = await client.post(`/api/columns/${todo}/cards`, { title: 'Top', index: 0 })
    expect([a.status, b.status, top.status]).toEqual([201, 201, 201])
    let board = await client.get(`/api/boards/${boardId}`)
    expect(board.body.cards.map((c: { title: string }) => c.title)).toEqual(['Top', 'A', 'B'])

    // Move B between Top and A, then A to another column.
    await client.post(`/api/cards/${b.body.id}/move`, { columnId: todo, index: 1 })
    await client.post(`/api/cards/${a.body.id}/move`, { columnId: columns[2]!.id, index: 0 })
    board = await client.get(`/api/boards/${boardId}`)
    const titlesIn = (col: string) => board.body.cards.filter((c: { columnId: string }) => c.columnId === col).map((c: { title: string }) => c.title)
    expect(titlesIn(todo)).toEqual(['Top', 'B'])
    expect(titlesIn(columns[2]!.id)).toEqual(['A'])

    const detail = await client.get(`/api/cards/${a.body.id}`)
    expect(detail.body.activity.map((x: { action: string }) => x.action)).toContain('card.moved')
  })

  it('handles labels, due dates, checklists and archiving', async () => {
    const { client, workspaceId } = await signUp(h)
    const { boardId, columns } = await seedBoard(client, workspaceId)
    const label = await client.post(`/api/boards/${boardId}/labels`, { name: 'Urgente', color: 'tomato' })
    expect(label.status).toBe(201)
    const card = await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Preparar demo' })
    const due = '2026-12-01T12:00:00.000Z'
    const upd = await client.patch(`/api/cards/${card.body.id}`, { labelIds: [label.body.id], dueAt: due, description: '## Notas' })
    expect(upd.body.labelIds).toEqual([label.body.id])
    expect(upd.body.dueAt).toBe(due)
    expect(upd.body.hasDescription).toBe(true)

    const list = await client.post(`/api/cards/${card.body.id}/checklists`, { title: 'Pasos' })
    const i1 = await client.post(`/api/checklists/${list.body.id}/items`, { text: 'Guion' })
    await client.post(`/api/checklists/${list.body.id}/items`, { text: 'Ensayo' })
    await client.patch(`/api/checklist-items/${i1.body.id}`, { done: true })
    const board = await client.get(`/api/boards/${boardId}`)
    expect(board.body.cards[0].checklist).toEqual({ done: 1, total: 2 })

    // A label from another board is rejected.
    const other = await seedBoard(client, workspaceId)
    const foreign = await client.post(`/api/boards/${other.boardId}/labels`, { name: 'x', color: 'jade' })
    expect((await client.patch(`/api/cards/${card.body.id}`, { labelIds: [foreign.body.id] })).status).toBe(400)

    expect((await client.post(`/api/cards/${card.body.id}/archive`)).status).toBe(204)
    expect((await client.get(`/api/boards/${boardId}`)).body.cards).toHaveLength(0)
    expect((await client.get(`/api/boards/${boardId}/archived`)).body).toHaveLength(1)
    await client.post(`/api/cards/${card.body.id}/restore`)
    expect((await client.get(`/api/boards/${boardId}`)).body.cards).toHaveLength(1)
  })

  it('ticks a card off and back, leaving it where it is', async () => {
    const { client, workspaceId } = await signUp(h)
    const { boardId, columns } = await seedBoard(client, workspaceId)
    const card = await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Llamar al cliente', dueAt: new Date(Date.now() + 86_400_000).toISOString() })
    expect(card.body.completed).toBe(false)
    const events: Array<{ action: string; cardId?: string; boardId?: string }> = []
    const stop = h.bus.subscribe(workspaceId, (e) => events.push(e))

    const done = await client.patch(`/api/cards/${card.body.id}`, { completed: true })
    expect(done.status).toBe(200)
    expect(done.body).toMatchObject({ completed: true, columnId: columns[0]!.id, version: 1 })
    expect(events.at(-1)).toMatchObject({ action: 'card.completed', cardId: card.body.id, boardId })
    const board = await client.get(`/api/boards/${boardId}`)
    expect(board.body.cards[0]).toMatchObject({ id: card.body.id, completed: true, columnId: columns[0]!.id })
    expect((await client.get(`/api/cards/${card.body.id}`)).body.completed).toBe(true)
    // Ticked off, it is not due any more.
    expect((await client.get(`/api/workspaces/${workspaceId}/home`)).body.dueCards.map((c: { id: string }) => c.id)).not.toContain(card.body.id)

    // Moving it to the last column neither ticks nor unticks it.
    const other = await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Sin marcar' })
    const moved = await client.post(`/api/cards/${other.body.id}/move`, { columnId: columns[2]!.id, index: 0 })
    expect(moved.body.completed).toBe(false)

    // Sent again, the same value changes nothing; ticked off with other fields, each reads as itself.
    events.length = 0
    await client.patch(`/api/cards/${card.body.id}`, { completed: true })
    expect(events).toHaveLength(0)
    const back = await client.patch(`/api/cards/${card.body.id}`, { completed: false, title: 'Llamar al cliente hoy' })
    expect(back.body).toMatchObject({ completed: false, title: 'Llamar al cliente hoy' })
    expect(events.map((e) => e.action)).toEqual(['card.uncompleted', 'card.updated'])
    expect((await client.get(`/api/workspaces/${workspaceId}/home`)).body.dueCards.map((c: { id: string }) => c.id)).toContain(card.body.id)
    stop()

    const activity = (await client.get(`/api/cards/${card.body.id}`)).body.activity as Array<{ action: string; meta: { fields?: string } }>
    expect(activity.map((a) => a.action)).toEqual(expect.arrayContaining(['card.completed', 'card.uncompleted', 'card.updated']))
    expect(activity.find((a) => a.action === 'card.updated')?.meta.fields).toBe('title')

    // Made already ticked off.
    const ready = await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Ya hecha', completed: true })
    expect(ready.body.completed).toBe(true)
    expect((await client.patch(`/api/cards/${card.body.id}`, { completed: 'yes' })).status).toBe(400)
  })

  it('reaches every archived card a page at a time, and finds them when asked to', async () => {
    const { client, workspaceId } = await signUp(h)
    const { boardId, columns } = await seedBoard(client, workspaceId)
    const archived: string[] = []
    for (let i = 0; i < 250; i++) {
      const card = await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: `Archivada ${i}` })
      expect((await client.post(`/api/cards/${card.body.id}/archive`)).status).toBe(204)
      archived.push(card.body.id)
    }
    // Many archived in the same instant: the cursor goes by the card too.
    const seen: string[] = []
    let url = `/api/boards/${boardId}/archived`
    for (let pages = 0; pages < 10; pages++) {
      const page = (await client.get(url)).body as Array<{ id: string; archivedAt: string }>
      seen.push(...page.map((c) => c.id))
      if (page.length < 50) break
      const last = page.at(-1)!
      url = `/api/boards/${boardId}/archived?before=${encodeURIComponent(last.archivedAt)}&beforeId=${last.id}`
    }
    expect(seen).toHaveLength(250)
    expect(new Set(seen).size).toBe(250)
    expect([...seen].sort()).toEqual([...archived].sort())
    // Most recently archived first.
    expect(seen[0]).toBe(archived.at(-1))

    // Search leaves them out, unless asked to include them, and then says which are archived.
    const search = async (q: string) => (await client.get(`/api/workspaces/${workspaceId}/search?q=${encodeURIComponent(q)}`)).body as Array<{ id: string; archived?: boolean }>
    expect(await search('Archivada 7')).toEqual([])
    const found = (await client.get(`/api/workspaces/${workspaceId}/search?q=${encodeURIComponent('Archivada 7')}&archived=1`)).body as Array<{ id: string; archived?: boolean }>
    expect(found.map((r) => r.id)).toContain(archived[7])
    expect(found.every((r) => r.archived === true)).toBe(true)
  })

  it('keeps a due date on the calendar day it names, and refuses what names no day', async () => {
    const { client, workspaceId } = await signUp(h)
    const { columns } = await seedBoard(client, workspaceId)
    // Late on the 17th in New York is already the 18th in UTC: it stays the 17th, for everyone.
    const card = await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Entregar', dueAt: '2026-11-17T23:30-05:00' })
    expect(card.status, JSON.stringify(card.body)).toBe(201)
    expect(card.body.dueAt).toBe('2026-11-17T12:00:00.000Z')
    const dayOnly = await client.patch(`/api/cards/${card.body.id}`, { dueAt: '2026-12-01' })
    expect(dayOnly.status).toBe(200)
    expect(dayOnly.body.dueAt).toBe('2026-12-01T12:00:00.000Z')

    for (const dueAt of ['12', '0000-01-01', '2026-02-30', 'mañana']) {
      const refused = await client.patch(`/api/cards/${card.body.id}`, { dueAt })
      expect(refused.status, dueAt).toBe(400)
      expect(JSON.stringify(refused.body.error), dueAt).toContain('YYYY-MM-DD')
    }
    expect((await client.get(`/api/cards/${card.body.id}`)).body.dueAt).toBe('2026-12-01T12:00:00.000Z')
  })

  it('tells, column by column, how many archived cards would be deleted with it', async () => {
    const { client, workspaceId } = await signUp(h)
    const { boardId, columns } = await seedBoard(client, workspaceId)
    const archive = async (columnId: string, title: string) => {
      const card = await client.post(`/api/columns/${columnId}/cards`, { title })
      await client.post(`/api/cards/${card.body.id}/archive`)
    }
    await archive(columns[2]!.id, 'Hecha 1')
    await archive(columns[2]!.id, 'Hecha 2')
    await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Abierta' })
    const board = await client.get(`/api/boards/${boardId}`)
    expect(board.body.columns.map((c: { archivedCards: number }) => c.archivedCards)).toEqual([0, 0, 2])
    // Deleting the column deletes its archived cards too.
    expect((await client.del(`/api/columns/${columns[2]!.id}`)).status).toBe(200)
    expect((await client.get(`/api/boards/${boardId}/archived`)).body).toHaveLength(0)
  })

  it('refuses a description edited from an old version, and never conflicts over other fields', async () => {
    const { client, workspaceId } = await signUp(h)
    const { boardId, columns } = await seedBoard(client, workspaceId)
    const card = await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Con versión', description: 'Primera' })
    expect(card.body.version).toBe(1)
    const events: Array<{ action: string; version?: number }> = []
    const stop = h.bus.subscribe(workspaceId, (e) => events.push(e))

    const saved = await client.patch(`/api/cards/${card.body.id}`, { description: 'Segunda', baseVersion: 1 })
    expect(saved.status).toBe(200)
    expect(saved.body.version).toBe(2)
    // The live update says which version the description reached, so an open card can refresh it.
    expect(events.at(-1)).toMatchObject({ action: 'card.updated', cardId: card.body.id, version: 2 })

    const stale = await client.patch(`/api/cards/${card.body.id}`, { description: 'Pisada', baseVersion: 1 })
    expect(stale.status).toBe(409)
    expect(stale.body.error).toMatchObject({ code: 'conflict', details: { currentVersion: 2 } })
    expect((await client.get(`/api/cards/${card.body.id}`)).body).toMatchObject({ description: 'Segunda', version: 2 })

    // Only the description carries a version: renaming or relabelling never conflicts and leaves it alone.
    const renamed = await client.patch(`/api/cards/${card.body.id}`, { title: 'Renombrada', baseVersion: 1 })
    expect(renamed.status).toBe(200)
    expect(renamed.body.version).toBe(2)
    expect(events.at(-1)).not.toHaveProperty('version')

    // Without a base version the last write wins, as before.
    const blind = await client.patch(`/api/cards/${card.body.id}`, { description: 'Tercera' })
    expect(blind.body.version).toBe(3)
    const board = await client.get(`/api/boards/${boardId}`)
    expect(board.body.cards.find((c: { id: string }) => c.id === card.body.id).version).toBe(3)
    stop()
  })

  it('counts the open cards of each board in the overview', async () => {
    const { client, workspaceId } = await signUp(h)
    const first = await seedBoard(client, workspaceId)
    const second = await seedBoard(client, workspaceId)
    await client.post(`/api/columns/${first.columns[0]!.id}/cards`, { title: 'A' })
    await client.post(`/api/columns/${first.columns[2]!.id}/cards`, { title: 'B (done, still open)' })
    const archived = await client.post(`/api/columns/${first.columns[1]!.id}/cards`, { title: 'C' })
    await client.post(`/api/cards/${archived.body.id}/archive`)
    await client.post(`/api/columns/${second.columns[0]!.id}/cards`, { title: 'D' })

    const overview = await client.get(`/api/workspaces/${workspaceId}/overview`)
    const boards = overview.body.projects.flatMap((p: { boards: Array<{ id: string; cardCount: number }> }) => p.boards)
    const countOf = (id: string) => boards.find((b: { id: string }) => b.id === id).cardCount
    expect(countOf(first.boardId)).toBe(2)
    expect(countOf(second.boardId)).toBe(1)
  })

  it("names default columns in the owner's language, also for their agents", async () => {
    const { client, workspaceId } = await signUp(h)
    expect((await client.patch('/api/account', { locale: 'es' })).body.locale).toBe('es')
    expect((await seedBoard(client, workspaceId)).columns.map((c) => c.name)).toEqual(['Por hacer', 'En curso', 'Hecho'])

    const token = await client.post('/api/tokens', { name: 'Claude', workspaceId, scopes: ['tasks:write'], expiresInDays: 30 })
    const agent = new Client(h, token.body.token)
    const project = await client.post(`/api/workspaces/${workspaceId}/projects`, { name: 'Agentes' })
    const board = await agent.post(`/api/projects/${project.body.id}/boards`, { name: 'Del agente' })
    expect(board.status).toBe(201)
    const detail = await agent.get(`/api/boards/${board.body.id}`)
    expect(detail.body.columns.map((c: { name: string }) => c.name)).toEqual(['Por hacer', 'En curso', 'Hecho'])

    await client.patch('/api/account', { locale: 'ja' })
    expect((await seedBoard(client, workspaceId)).columns.map((c) => c.name)).toEqual(['未着手', '進行中', '完了'])
  })

  it('reorders columns and refuses invalid moves', async () => {
    const { client, workspaceId } = await signUp(h)
    const { boardId, columns } = await seedBoard(client, workspaceId)
    await client.patch(`/api/columns/${columns[2]!.id}`, { index: 0 })
    const board = await client.get(`/api/boards/${boardId}`)
    expect(board.body.columns.map((c: { name: string }) => c.name)).toEqual(['Done', 'To do', 'In progress'])
    const card = await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'X' })
    // Another board of the workspace is fine; another workspace is not.
    const other = await seedBoard(client, workspaceId)
    const moved = await client.post(`/api/cards/${card.body.id}/move`, { columnId: other.columns[0]!.id, index: 0 })
    expect(moved.status).toBe(200)
    expect(moved.body.boardId).toBe(other.boardId)
    const stranger = await signUp(h, 'Otra Persona')
    const elsewhere = await seedBoard(stranger.client, stranger.workspaceId)
    expect((await client.post(`/api/cards/${card.body.id}/move`, { columnId: elsewhere.columns[0]!.id, index: 0 })).status).toBe(400)
  })
})
