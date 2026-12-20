import type { HistoryEntryDTO, Scope, UndoResultDTO } from '@orqevio/shared'
import { and, eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { cards, history } from '../src/db/schema'
import { Client, type Harness, createHarness, seedBoard, signUp } from './harness'

let h: Harness
beforeAll(async () => {
  h = await createHarness()
})
afterAll(async () => h.close())

const historyOf = async (client: Client, type: 'pages' | 'cards', id: string) => (await client.get(`/api/${type}/${id}/history`)).body as HistoryEntryDTO[]
const latest = async (client: Client, type: 'pages' | 'cards', id: string, kind: string) => (await historyOf(client, type, id)).find((e) => e.kind === kind)!

async function agent(client: Client, workspaceId: string, scopes: Scope[] = ['tasks:read', 'tasks:write', 'docs:read', 'docs:write'], name = 'Asistente') {
  const res = await client.post('/api/tokens', { name, workspaceId, scopes, expiresInDays: 30 })
  expect(res.status).toBe(201)
  return new Client(h, res.body.token)
}

async function undo(client: Client, body: Record<string, unknown>) {
  const res = await client.post('/api/history/undo', body)
  expect(res.status, JSON.stringify(res.body)).toBe(200)
  return res.body as UndoResultDTO
}

describe('undo', () => {
  it('takes back each change to a card, and records undoing it as a change of its own', async () => {
    const { client, workspaceId } = await signUp(h)
    const { projectId, boardId, columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId)
    const urgent = (await client.post(`/api/boards/${boardId}/labels`, { name: 'Urgente', color: 'tomato' })).body.id as string
    const page = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Informe' })).body.id as string
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Contrato', description: 'Revisar' })).body.id as string
    const list = (await client.post(`/api/cards/${card}/checklists`, { title: 'Pasos' })).body.id as string
    const item = (await client.post(`/api/checklists/${list}/items`, { text: 'Leer' })).body.id as string

    // What the agent does, one change at a time, and undoing each.
    const steps: Array<[() => Promise<unknown>, string, () => Promise<void>]> = [
      [() => bot.patch(`/api/cards/${card}`, { title: 'Contrato firmado' }), 'card.title', async () => expect((await client.get(`/api/cards/${card}`)).body.title).toBe('Contrato')],
      [() => bot.patch(`/api/cards/${card}`, { description: 'Revisar y firmar' }), 'card.description', async () => expect((await client.get(`/api/cards/${card}`)).body.description).toBe('Revisar')],
      [() => bot.patch(`/api/cards/${card}`, { dueAt: '2026-12-01T12:00:00.000Z' }), 'card.due', async () => expect((await client.get(`/api/cards/${card}`)).body.dueAt).toBeNull()],
      [() => bot.patch(`/api/cards/${card}`, { labelIds: [urgent] }), 'card.labels', async () => expect((await client.get(`/api/cards/${card}`)).body.labelIds).toEqual([])],
      [() => bot.post(`/api/cards/${card}/move`, { columnId: columns[1]!.id, index: 0 }), 'card.moved', async () => expect((await client.get(`/api/cards/${card}`)).body.columnId).toBe(columns[0]!.id)],
      [() => bot.post(`/api/cards/${card}/archive`), 'card.archived', async () => expect((await client.get(`/api/cards/${card}`)).body.archivedAt).toBeNull()],
      [() => bot.patch(`/api/cards/${card}`, { completed: true }), 'card.completed', async () => expect((await client.get(`/api/cards/${card}`)).body.completed).toBe(false)],
      [() => bot.patch(`/api/checklists/${list}`, { title: 'Pasos a seguir' }), 'checklist.title', async () => expect((await client.get(`/api/cards/${card}`)).body.checklists[0].title).toBe('Pasos')],
      [() => bot.patch(`/api/checklist-items/${item}`, { text: 'Leerlo' }), 'item.text', async () => expect((await client.get(`/api/cards/${card}`)).body.checklists[0].items[0].text).toBe('Leer')],
      [() => bot.patch(`/api/checklist-items/${item}`, { done: true }), 'item.done', async () => expect((await client.get(`/api/cards/${card}`)).body.checklists[0].items[0].done).toBe(false)],
      [() => bot.post(`/api/cards/${card}/pages`, { pageId: page }), 'card.linked', async () => expect((await client.get(`/api/cards/${card}`)).body.pages).toEqual([])],
      [() => bot.post(`/api/checklists/${list}/items`, { text: 'Firmar' }), 'item.created', async () => expect((await client.get(`/api/cards/${card}`)).body.checklists[0].items).toHaveLength(1)],
      [() => bot.post(`/api/cards/${card}/checklists`, { title: 'Extra' }), 'checklist.created', async () => expect((await client.get(`/api/cards/${card}`)).body.checklists).toHaveLength(1)],
      // What only people delete comes back from the trash.
      [() => client.del(`/api/checklist-items/${item}`), 'item.deleted', async () => expect((await client.get(`/api/cards/${card}`)).body.checklists[0].items).toHaveLength(1)],
      [() => client.upload(`/api/cards/${card}/attachments`, 'pdf', { name: 'contrato.pdf', type: 'application/pdf' }), 'attachment.created', async () => expect((await client.get(`/api/cards/${card}`)).body.attachmentList).toEqual([])],
    ]
    for (const [change, kind, check] of steps) {
      await change()
      const entry = await latest(client, 'cards', card, kind)
      const result = await undo(client, { ids: [entry.id] })
      expect([result.applied, result.undone, result.plan[0]!.status], kind).toEqual([true, 1, 'ready'])
      await check()
      // Undoing it again finds nothing to do.
      expect((await undo(client, { ids: [entry.id] })).plan[0]!.status, kind).toBe('unchanged')
    }

    // Each undo is in the history, saying which change it took back; and can be undone too.
    const entries = await historyOf(client, 'cards', card)
    const undoTitle = entries.find((e) => e.kind === 'card.title' && e.meta.undoOf)!
    expect(undoTitle).toMatchObject({ before: 'Contrato firmado', after: 'Contrato', actor: { kind: 'user' } })
    await undo(client, { ids: [undoTitle.id] })
    expect((await client.get(`/api/cards/${card}`)).body.title).toBe('Contrato firmado')
  })

  it('takes back changes to a page: its text, name, icon and place, and making or deleting it', async () => {
    const { client, workspaceId } = await signUp(h, 'Páginas')
    const { projectId } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId)
    const parent = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Guías' })).body.id as string
    const page = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Estilo', content: 'Frases cortas.' })).body.id as string
    const version = (await client.get(`/api/pages/${page}`)).body.version as number
    await bot.patch(`/api/pages/${page}`, { content: 'Frases cortas.\n\nSin tecnicismos.', baseVersion: version })
    await bot.patch(`/api/pages/${page}`, { title: 'Estilo y tono', icon: '✍️' })
    await bot.post(`/api/pages/${page}/move`, { parentId: parent, index: 0 })

    for (const kind of ['page.moved', 'page.icon', 'page.title', 'page.content']) await undo(client, { ids: [(await latest(client, 'pages', page, kind)).id] })
    expect((await client.get(`/api/pages/${page}`)).body).toMatchObject({ title: 'Estilo', icon: null, content: 'Frases cortas.', parentId: null })

    // A page the agent made goes to the trash; a page someone deleted comes back from it.
    const made = (await bot.post(`/api/projects/${projectId}/pages`, { title: 'Borrador del agente' })).body.id as string
    await undo(client, { ids: [(await latest(client, 'pages', made, 'page.created')).id] })
    expect((await client.get(`/api/pages/${made}`)).status).toBe(404)
    await client.del(`/api/pages/${parent}`)
    const deleted = h.db.select({ id: history.id }).from(history).where(and(eq(history.entityId, parent), eq(history.kind, 'page.deleted'))).get()!
    await undo(client, { ids: [deleted.id] })
    expect((await client.get(`/api/pages/${parent}`)).status).toBe(200)
  })

  it('asks first when someone changed the same thing since, then skips it or undoes it anyway', async () => {
    const { client, workspaceId, user } = await signUp(h, 'Conflictos')
    const { columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId)
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'A' })).body.id as string
    await bot.patch(`/api/cards/${card}`, { title: 'B' })
    const byAgent = await latest(client, 'cards', card, 'card.title')
    await client.patch(`/api/cards/${card}`, { title: 'C' })

    const asked = await undo(client, { ids: [byAgent.id] })
    expect(asked).toMatchObject({ applied: false, undone: 0 })
    expect(asked.plan[0]).toMatchObject({ status: 'conflict', current: 'C', changedBy: { kind: 'user', id: user.id }, entityTitle: 'C' })
    expect((await client.get(`/api/cards/${card}`)).body.title).toBe('C')

    expect(await undo(client, { ids: [byAgent.id], conflicts: 'skip' })).toMatchObject({ applied: true, undone: 0, skipped: 1 })
    expect((await client.get(`/api/cards/${card}`)).body.title).toBe('C')
    expect(await undo(client, { ids: [byAgent.id], conflicts: 'force' })).toMatchObject({ applied: true, undone: 1, skipped: 0 })
    expect((await client.get(`/api/cards/${card}`)).body.title).toBe('A')

    // A card the agent made and someone worked on since asks too; its own later changes don't count.
    const made = (await bot.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Del agente', description: 'Hecha por el agente' })).body.id as string
    await bot.patch(`/api/cards/${made}`, { title: 'Del agente, revisada' })
    const creation = await latest(client, 'cards', made, 'card.created')
    expect((await undo(client, { ids: [creation.id] })).plan[0]!.status).toBe('ready')
    await client.post(`/api/trash/${(await client.get(`/api/workspaces/${workspaceId}/trash`)).body[0].trashId}/restore`)
    await client.patch(`/api/cards/${made}`, { description: 'Con notas mías' })
    expect((await undo(client, { ids: [creation.id] })).plan[0]).toMatchObject({ status: 'conflict', changedBy: { kind: 'user' } })
  })

  it('takes back everything an agent did from one change on, newest first, and nothing else', async () => {
    const { client, workspaceId } = await signUp(h, 'Lotes')
    const { projectId, columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId)
    const other = await agent(client, workspaceId, undefined, 'Otro agente')
    const kept = (await bot.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'De antes' })).body.id as string
    const page = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Plan', content: 'Uno' })).body.id as string

    // The reorganisation to undo.
    const card = (await bot.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Nueva' })).body.id as string
    const first = await latest(client, 'cards', card, 'card.created')
    await bot.patch(`/api/cards/${card}`, { title: 'Nueva v2' })
    await bot.patch(`/api/cards/${card}`, { title: 'Nueva v3' })
    await bot.post(`/api/cards/${kept}/move`, { columnId: columns[1]!.id, index: 0 })
    let version = (await client.get(`/api/pages/${page}`)).body.version as number
    version = (await bot.patch(`/api/pages/${page}`, { content: 'Uno\nDos', baseVersion: version })).body.version
    await bot.patch(`/api/pages/${page}`, { title: 'Plan v2' })
    // Meanwhile: a person edits the page's text, another agent renames the card.
    await client.patch(`/api/pages/${page}`, { content: 'Uno\nDos\nTres', baseVersion: version })
    await other.patch(`/api/cards/${kept}`, { title: 'De antes, renombrada' })

    // A dry run plans without undoing anything, conflicts or not.
    const planned = await undo(client, { since: first.id, dryRun: true, conflicts: 'force' })
    expect([planned.applied, planned.plan.length]).toEqual([false, 6])
    expect((await client.get(`/api/cards/${card}`)).body.title).toBe('Nueva v3')
    const asked = await undo(client, { since: first.id })
    expect(asked.applied).toBe(false)
    expect(asked.plan.map((p) => [p.kind, p.status])).toEqual([
      ['page.title', 'ready'],
      ['page.content', 'conflict'],
      ['card.moved', 'ready'],
      ['card.title', 'ready'],
      ['card.title', 'ready'],
      ['card.created', 'ready'],
    ])
    const done = await undo(client, { since: first.id, conflicts: 'skip' })
    expect(done).toMatchObject({ applied: true, undone: 5, skipped: 1, failed: 0 })
    expect((await client.get(`/api/cards/${card}`)).status).toBe(404)
    expect((await client.get(`/api/cards/${kept}`)).body).toMatchObject({ title: 'De antes, renombrada', columnId: columns[0]!.id })
    expect((await client.get(`/api/pages/${page}`)).body).toMatchObject({ title: 'Plan', content: 'Uno\nDos\nTres' })
  })

  it('puts back a version of a page or a description, as a new change', async () => {
    const { client, workspaceId } = await signUp(h, 'Versiones')
    const { projectId, columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId)
    const page = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Acta', content: 'v1' })).body.id as string
    let version = (await client.get(`/api/pages/${page}`)).body.version as number
    for (const content of ['v2', 'v3']) version = (await bot.patch(`/api/pages/${page}`, { content, baseVersion: version })).body.version
    const v2 = (await historyOf(client, 'pages', page)).filter((e) => e.kind === 'page.content')[1]!
    expect((await client.post(`/api/history/${v2.id}/restore`)).status).toBe(204)
    expect((await client.get(`/api/pages/${page}`)).body.content).toBe('v2')
    const restored = await latest(client, 'pages', page, 'page.content')
    expect(restored.meta.restoredFrom).toBe(v2.id)

    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Ficha', description: 'd1' })).body.id as string
    await bot.patch(`/api/cards/${card}`, { description: 'd2' })
    const d1 = (await historyOf(client, 'cards', card)).find((e) => e.kind === 'card.description' && e.actor.kind === 'user')!
    expect((await client.post(`/api/history/${d1.id}/restore`)).status).toBe(204)
    expect((await client.get(`/api/cards/${card}`)).body.description).toBe('d1')
    // Only texts have versions.
    const created = await latest(client, 'cards', card, 'card.created')
    expect((await client.post(`/api/history/${created.id}/restore`)).status).toBe(400)
  })

  it('undoes due dates kept with the time they were sent, as older versions did, one after another', async () => {
    const { client, workspaceId } = await signUp(h, 'Fechas')
    const { columns } = await seedBoard(client, workspaceId)
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Pago' })).body.id as string
    await client.patch(`/api/cards/${card}`, { dueAt: '2026-12-01' })
    // By someone else, or the two would be one change.
    await (await agent(client, workspaceId)).patch(`/api/cards/${card}`, { dueAt: '2026-12-02' })
    // As an older version kept them: the time sent, not 12:00 UTC.
    const [second, first] = (await historyOf(client, 'cards', card)).filter((e) => e.kind === 'card.due')
    h.db.update(history).set({ after: '2026-12-01T09:00:00.000Z' }).where(eq(history.id, first!.id)).run()
    h.db.update(history).set({ before: '2026-12-01T09:00:00.000Z', after: '2026-12-02T09:00:00.000Z' }).where(eq(history.id, second!.id)).run()
    h.db.update(cards).set({ dueAt: new Date('2026-12-02T09:00:00.000Z') }).where(eq(cards.id, card)).run()

    // Undoing the newer one sets the 1st at 12:00 UTC: still the day the older change set.
    const result = await undo(client, { ids: [second!.id, first!.id] })
    expect(result.plan.map((p) => p.status)).toEqual(['ready', 'ready'])
    expect(result).toMatchObject({ applied: true, undone: 2, skipped: 0 })
    expect((await client.get(`/api/cards/${card}`)).body.dueAt).toBeNull()
  })

  it('is for people who can open the workspace', async () => {
    const { client, workspaceId } = await signUp(h, 'Permisos')
    const { columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId)
    const card = (await bot.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Del agente', description: 'x' })).body.id as string
    const entry = await latest(client, 'cards', card, 'card.created')
    const text = await latest(client, 'cards', card, 'card.description')
    expect((await bot.post('/api/history/undo', { ids: [entry.id] })).status).toBe(403)
    expect((await bot.post(`/api/history/${text.id}/restore`)).status).toBe(403)
    const stranger = await signUp(h, 'Ajena')
    expect((await stranger.client.post('/api/history/undo', { ids: [entry.id] })).status).toBe(404)
    expect((await stranger.client.post(`/api/history/${text.id}/restore`)).status).toBe(404)
    expect((await client.post('/api/history/undo', { ids: [entry.id], since: entry.id })).status).toBe(400)
  })

  it('counts what others did under a page, or in a long checklist, as changed since', async () => {
    const { client, workspaceId } = await signUp(h, 'Debajo')
    const { projectId, columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId)
    // A page the agent made, with a subpage someone else made under it.
    const parent = (await bot.post(`/api/projects/${projectId}/pages`, { title: 'Del agente' })).body.id as string
    await bot.post(`/api/projects/${projectId}/pages`, { title: 'Suya también', parentId: parent })
    const created = await latest(client, 'pages', parent, 'page.created')
    expect((await undo(client, { ids: [created.id], dryRun: true })).plan[0]!.status).toBe('ready')
    const child = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Mía', parentId: parent })).body.id as string
    expect((await undo(client, { ids: [created.id] })).plan[0]).toMatchObject({ status: 'conflict', changedBy: { kind: 'user' } })
    expect(await undo(client, { ids: [created.id], conflicts: 'skip' })).toMatchObject({ undone: 0, skipped: 1 })
    expect((await client.get(`/api/pages/${child}`)).status).toBe(200)

    // A card someone linked to a page the agent made: deleting the page would take the link.
    const linkedTo = (await bot.post(`/api/projects/${projectId}/pages`, { title: 'Enlazada' })).body.id as string
    const sub = (await bot.post(`/api/projects/${projectId}/pages`, { title: 'Subpágina', parentId: linkedTo })).body.id as string
    const linkedCreated = await latest(client, 'pages', linkedTo, 'page.created')
    const someCard = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Con enlace' })).body.id as string
    await client.post(`/api/cards/${someCard}/pages`, { pageId: sub })
    expect((await undo(client, { ids: [linkedCreated.id] })).plan[0]).toMatchObject({ status: 'conflict', changedBy: { kind: 'user' } })

    // A checklist the agent made, with someone's change to its 95th item.
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Larga' })).body.id as string
    const list = (await bot.post(`/api/cards/${card}/checklists`, { title: 'Muchos pasos' })).body.id as string
    let last = ''
    for (let i = 1; i <= 95; i++) last = (await bot.post(`/api/checklists/${list}/items`, { text: `Paso ${i}` })).body.id
    // Past the first page of the history: looked up directly.
    const listCreated = h.db.select({ id: history.id }).from(history).where(and(eq(history.subjectId, list), eq(history.kind, 'checklist.created'))).get()!
    await client.patch(`/api/checklist-items/${last}`, { done: true })
    expect((await undo(client, { ids: [listCreated.id] })).plan[0]!.status).toBe('conflict')
  })

  it('keeps undoing or restoring a text a change of its own, apart from the edits after it', async () => {
    const { client, workspaceId } = await signUp(h, 'Aparte')
    const { columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId)
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'A' })).body.id as string
    await bot.patch(`/api/cards/${card}`, { title: 'B' })
    await undo(client, { ids: [(await latest(client, 'cards', card, 'card.title')).id] })
    const undid = await latest(client, 'cards', card, 'card.title')
    expect(undid).toMatchObject({ before: 'B', after: 'A', meta: { undoOf: expect.any(String) } })
    // Editing it right after is a change of its own; editing it back to B doesn't erase the undo either.
    await client.patch(`/api/cards/${card}`, { title: 'C' })
    await client.patch(`/api/cards/${card}`, { title: 'B' })
    const titles = (await historyOf(client, 'cards', card)).filter((e) => e.kind === 'card.title')
    expect(titles.map((e) => [e.before, e.after])).toEqual([
      ['A', 'B'],
      ['B', 'A'],
      ['A', 'B'],
    ])
    expect(titles[1]!.id).toBe(undid.id)
  })

  it('counts a change made in the same millisecond as the one undone as made after it', async () => {
    const { client, workspaceId } = await signUp(h, 'Mismo instante')
    const { columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId)
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(Date.now() + 60_000)
      const card = (await bot.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Al instante' })).body.id as string
      await client.patch(`/api/cards/${card}`, { title: 'Al instante, revisada' })
      vi.useRealTimers()
      const created = await latest(client, 'cards', card, 'card.created')
      const edited = await latest(client, 'cards', card, 'card.title')
      expect(edited.updatedAt).toBe(created.updatedAt)
      expect((await undo(client, { ids: [created.id] })).plan[0]).toMatchObject({ status: 'conflict', changedBy: { kind: 'user' } })
    } finally {
      vi.useRealTimers()
    }
  })

  it('takes several versions of a long text back to the first, comparing them where they are stored', async () => {
    const { client, workspaceId } = await signUp(h, 'Versiones largas')
    const { projectId } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId)
    const long = (word: string) => `${word} `.repeat(20_000)
    const page = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Larga', content: long('uno') })).body.id as string
    let version = (await client.get(`/api/pages/${page}`)).body.version as number
    for (const word of ['dos', 'tres', 'cuatro']) version = (await bot.patch(`/api/pages/${page}`, { content: long(word), baseVersion: version })).body.version
    const first = (await historyOf(client, 'pages', page)).filter((e) => e.kind === 'page.content' && e.actor.kind === 'agent').at(-1)!
    const planned = await undo(client, { since: first.id, dryRun: true })
    expect(planned.plan.map((p) => p.status)).toEqual(['ready', 'ready', 'ready'])
    expect(await undo(client, { since: first.id })).toMatchObject({ applied: true, undone: 3 })
    expect((await client.get(`/api/pages/${page}`)).body.content).toBe(long('uno'))
    // Someone's edit on top makes the newest a conflict, showing the start of the text as it is now.
    await bot.patch(`/api/pages/${page}`, { content: long('cinco'), baseVersion: (await client.get(`/api/pages/${page}`)).body.version })
    const fifth = (await historyOf(client, 'pages', page))[0]!
    await client.patch(`/api/pages/${page}`, { content: long('seis'), baseVersion: (await client.get(`/api/pages/${page}`)).body.version })
    const conflict = (await undo(client, { ids: [fifth.id] })).plan[0]!
    expect(conflict.status).toBe('conflict')
    expect(String(conflict.current)).toBe(long('seis').slice(0, 200))
  })

  it('says what can no longer be undone, and why', async () => {
    const { client, workspaceId } = await signUp(h, 'Imposible')
    const { columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId)
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Mudanza' })).body.id as string
    await bot.post(`/api/cards/${card}/move`, { columnId: columns[1]!.id, index: 0 })
    const moved = await latest(client, 'cards', card, 'card.moved')
    const columnTrash = (await client.del(`/api/columns/${columns[0]!.id}`)).body.trashId as string
    // Its old column is in the trash: it says so, with where to find it there.
    expect((await undo(client, { ids: [moved.id] })).plan[0]).toMatchObject({ status: 'impossible', reason: 'place_in_trash', trashKey: `column:${columns[0]!.id}` })
    expect((await client.del(`/api/trash/${columnTrash}`)).status).toBe(204)
    expect((await undo(client, { ids: [moved.id] })).plan[0]).toMatchObject({ status: 'impossible', reason: 'place_gone' })

    const trashId = (await client.del(`/api/cards/${card}`)).body.trashId as string
    const deleted = h.db.select({ id: history.id }).from(history).where(and(eq(history.entityId, card), eq(history.kind, 'card.deleted'))).get()
    expect((await client.del(`/api/trash/${trashId}`)).status).toBe(204)
    // Deleting for good forgets the card's history: there is nothing left to undo.
    expect((await client.post('/api/history/undo', { ids: [deleted?.id ?? moved.id] })).status).toBe(404)
  })

  it('takes a card back to its old board with the labels it lost, and a file back where it was', async () => {
    const { client, workspaceId } = await signUp(h, 'Entre tableros')
    const { projectId, boardId, columns } = await seedBoard(client, workspaceId)
    const other = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId, ['tasks:read', 'tasks:write', 'docs:read', 'docs:write', 'organize'])
    const label = (await client.post(`/api/boards/${boardId}/labels`, { name: 'Bug', color: 'tomato' })).body.id as string
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Viaje', labelIds: [label] })).body.id as string
    expect((await bot.post(`/api/cards/${card}/move`, { columnId: other.columns[0]!.id, index: 0 })).status).toBe(200)
    const moved = await latest(client, 'cards', card, 'card.moved')
    expect(moved.meta).toMatchObject({ labels: ['Bug'] })
    expect((await undo(client, { ids: [moved.id] })).undone).toBe(1)
    const back = (await client.get(`/api/cards/${card}`)).body
    expect(back).toMatchObject({ board: { id: boardId }, column: { id: columns[0]!.id } })
    expect(back.labels.map((l: { id: string }) => l.id)).toEqual([label])

    // A file the agent moved, and a person moved again since: undoing asks first.
    const page = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Destino' })).body.id as string
    const elsewhere = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Otro sitio' })).body.id as string
    const file = (await client.upload(`/api/cards/${card}/attachments`, 'x', { name: 'x.txt', type: 'text/plain' })).body.id as string
    expect((await bot.post(`/api/attachments/${file}/move`, { pageId: page })).status).toBe(200)
    const fileMoved = await latest(client, 'pages', page, 'attachment.moved')
    expect((await client.post(`/api/attachments/${file}/move`, { pageId: elsewhere })).status).toBe(200)
    expect((await undo(client, { ids: [fileMoved.id] })).plan[0]).toMatchObject({ status: 'conflict', current: { cardId: null, pageId: elsewhere } })
    expect((await undo(client, { ids: [fileMoved.id], conflicts: 'force' })).undone).toBe(1)
    expect((await client.get(`/api/cards/${card}`)).body.attachmentList.map((a: { id: string }) => a.id)).toEqual([file])
    // Undoing both entries of one move moves it once.
    expect((await bot.post(`/api/attachments/${file}/move`, { pageId: page })).status).toBe(200)
    const both = [await latest(client, 'pages', page, 'attachment.moved'), await latest(client, 'cards', card, 'attachment.moved')]
    const result = await undo(client, { ids: both.map((e) => e.id) })
    expect(result).toMatchObject({ undone: 1, failed: 0 })
    expect((await client.get(`/api/cards/${card}`)).body.attachmentList).toHaveLength(1)
  })

  it('moves an item in its checklist and a checklist among the card’s, in its history, and undoes it', async () => {
    const { client, workspaceId } = await signUp(h, 'Orden')
    const { columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId)
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Mudanza' })).body.id as string
    const before = (await client.post(`/api/cards/${card}/checklists`, { title: 'Antes' })).body.id as string
    const after = (await client.post(`/api/cards/${card}/checklists`, { title: 'Después' })).body.id as string
    const item = async (text: string) => (await client.post(`/api/checklists/${before}/items`, { text })).body.id as string
    const [a, b, c] = [await item('Cajas'), await item('Cinta'), await item('Mantas')]
    const lists = async () => ((await client.get(`/api/cards/${card}`)).body.checklists as Array<{ title: string; items: Array<{ text: string }> }>).map((l) => [l.title, l.items.map((i) => i.text)])

    // An item to the top; where it already is, nothing is recorded.
    expect((await client.patch(`/api/checklist-items/${c}`, { index: 0 })).status).toBe(200)
    expect((await client.patch(`/api/checklist-items/${c}`, { index: 0 })).status).toBe(200)
    expect(await lists()).toEqual([['Antes', ['Mantas', 'Cajas', 'Cinta']], ['Después', []]])
    const moves = (await historyOf(client, 'cards', card)).filter((e) => e.kind === 'item.moved')
    expect(moves).toHaveLength(1)
    expect(moves[0]).toMatchObject({ subjectId: c, before: 2, after: 0, meta: { text: 'Mantas' } })

    // A checklist before the other, by an agent.
    expect((await bot.patch(`/api/checklists/${after}`, { index: 0 })).status).toBe(204)
    expect((await lists()).map(([title]) => title)).toEqual(['Después', 'Antes'])
    const listMoved = await latest(client, 'cards', card, 'checklist.moved')
    expect(listMoved).toMatchObject({ subjectId: after, before: 1, after: 0, meta: { title: 'Después' }, actor: { kind: 'agent' } })
    expect((await client.patch(`/api/checklists/${after}`, { index: -1 })).status).toBe(400)

    // Undone, each goes back where it was.
    expect((await undo(client, { ids: [moves[0]!.id] })).plan[0]!.status).toBe('ready')
    expect((await undo(client, { ids: [listMoved.id] })).plan[0]!.status).toBe('ready')
    expect(await lists()).toEqual([['Antes', ['Cajas', 'Cinta', 'Mantas']], ['Después', []]])
    // Undone again, it is where it was: nothing changes, nor is recorded.
    const entries = (await historyOf(client, 'cards', card)).length
    await undo(client, { ids: [listMoved.id] })
    expect((await lists()).map(([title]) => title)).toEqual(['Antes', 'Después'])
    expect(await historyOf(client, 'cards', card)).toHaveLength(entries)

    // Whatever moved around it since, undoing puts it back in its place then: the others' moves
    // shift its place, and none is a conflict.
    await bot.patch(`/api/checklist-items/${a}`, { index: 1 })
    const agentMove = await latest(client, 'cards', card, 'item.moved')
    await client.patch(`/api/checklist-items/${c}`, { index: 0 })
    expect(await lists()).toEqual([['Antes', ['Mantas', 'Cinta', 'Cajas']], ['Después', []]])
    expect((await undo(client, { ids: [agentMove.id] })).plan[0]!.status).toBe('ready')
    expect(await lists()).toEqual([['Antes', ['Cajas', 'Mantas', 'Cinta']], ['Después', []]])

    // Several moves of one's own, undone at once: none is a conflict, and the order is back.
    await client.patch(`/api/checklist-items/${c}`, { index: 0 })
    const since = await latest(client, 'cards', card, 'item.moved')
    await client.patch(`/api/checklist-items/${b}`, { index: 0 })
    const plan = (await undo(client, { since: since.id, dryRun: true })).plan
    expect(plan.filter((p) => p.kind === 'item.moved').map((p) => p.status)).toEqual(['ready', 'ready'])
    expect(await undo(client, { since: since.id, conflicts: 'skip' })).toMatchObject({ undone: 2, skipped: 0 })
    expect(await lists()).toEqual([['Antes', ['Cajas', 'Mantas', 'Cinta']], ['Después', []]])

    // Moved, then deleted: undoing both brings it back from the trash, then to its place.
    const moved = await client.patch(`/api/checklist-items/${c}`, { index: 0 })
    expect(moved.status).toBe(200)
    const beforeMove = (await historyOf(client, 'cards', card)).find((e) => e.kind === 'item.moved')!
    expect((await client.del(`/api/checklist-items/${c}`)).status).toBe(200)
    const both = (await undo(client, { since: beforeMove.id, dryRun: true })).plan
    expect(both.map((p) => [p.kind, p.status])).toEqual([
      ['item.deleted', 'ready'],
      ['item.moved', 'ready'],
    ])
    expect(await undo(client, { since: beforeMove.id })).toMatchObject({ undone: 2, failed: 0 })
    expect(await lists()).toEqual([['Antes', ['Cajas', 'Mantas', 'Cinta']], ['Después', []]])
  })

  it('renames a file, in the history of where it is, and undoing gives it back its name wherever it went', async () => {
    const { client, workspaceId } = await signUp(h, 'Nombres')
    const { projectId, columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId, ['tasks:read', 'tasks:write'])
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Factura' })).body.id as string
    const page = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Archivo' })).body.id as string
    const file = (await client.upload(`/api/cards/${card}/attachments`, 'x', { name: 'scan001.pdf', type: 'application/pdf' })).body.id as string

    // Cleaned as an upload's name is; the same name changes nothing.
    const renamed = await bot.patch(`/api/attachments/${file}`, { name: '  luz/marzo.pdf ' })
    expect(renamed.status).toBe(200)
    expect(renamed.body).toMatchObject({ id: file, filename: 'luz_marzo.pdf', url: `/api/attachments/${file}` })
    expect((await bot.patch(`/api/attachments/${file}`, { name: 'luz_marzo.pdf' })).status).toBe(200)
    const entries = (await historyOf(client, 'cards', card)).filter((e) => e.kind === 'attachment.name')
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ before: 'scan001.pdf', after: 'luz_marzo.pdf', meta: { name: 'luz_marzo.pdf' }, actor: { kind: 'agent' } })
    // Downloaded with its new name.
    expect((await client.get(`/api/attachments/${file}`)).headers.get('content-disposition')).toContain('luz_marzo.pdf')
    expect((await bot.patch(`/api/attachments/${file}`, { name: '   ' })).status).toBe(400)
    // Two renames at once: the second starts from the first's name, as undoing it gives back.
    await Promise.all([client.patch(`/api/attachments/${file}`, { name: 'uno.pdf' }), bot.patch(`/api/attachments/${file}`, { name: 'dos.pdf' })])
    const [last, first] = (await historyOf(client, 'cards', card)).filter((e) => e.kind === 'attachment.name')
    expect(last!.before).toBe(first!.after)
    await client.patch(`/api/attachments/${file}`, { name: 'luz_marzo.pdf' })

    // Moved since, undoing still gives it back its name; and finds nothing more to do then.
    expect((await client.post(`/api/attachments/${file}/move`, { pageId: page })).status).toBe(200)
    expect((await undo(client, { ids: [entries[0]!.id] })).plan[0]).toMatchObject({ status: 'ready' })
    expect((await client.get(`/api/pages/${page}`)).body.attachments[0].filename).toBe('scan001.pdf')
    expect((await undo(client, { ids: [entries[0]!.id] })).plan[0]!.status).toBe('unchanged')

    // Renamed again by a person since, undoing the agent's name asks first.
    await client.post(`/api/attachments/${file}/move`, { cardId: card })
    await bot.patch(`/api/attachments/${file}`, { name: 'luz.pdf' })
    const agentName = await latest(client, 'cards', card, 'attachment.name')
    await client.patch(`/api/attachments/${file}`, { name: 'luz-marzo.pdf' })
    expect((await undo(client, { ids: [agentName.id] })).plan[0]).toMatchObject({ status: 'conflict', current: 'luz-marzo.pdf' })

    // A person's renames each stay a change of its own, even one after another: undoing the last
    // gives back the name before it, never one given elsewhere meanwhile.
    await client.post(`/api/attachments/${file}/move`, { pageId: page })
    await client.patch(`/api/attachments/${file}`, { name: 'a.pdf' })
    await client.post(`/api/attachments/${file}/move`, { cardId: card })
    await bot.patch(`/api/attachments/${file}`, { name: 'b.pdf' })
    await client.patch(`/api/attachments/${file}`, { name: 'c.pdf' })
    expect((await historyOf(client, 'cards', card)).filter((e) => e.kind === 'attachment.name').slice(0, 2).map((e) => [e.before, e.after])).toEqual([
      ['b.pdf', 'c.pdf'],
      ['a.pdf', 'b.pdf'],
    ])
    await undo(client, { ids: [(await latest(client, 'cards', card, 'attachment.name')).id] })
    expect((await client.get(`/api/cards/${card}`)).body.attachmentList[0].filename).toBe('b.pdf')
    await client.patch(`/api/attachments/${file}`, { name: 'luz-marzo.pdf' })

    // The card it was renamed on in the trash since, undoing still finds the file where it went.
    await bot.patch(`/api/attachments/${file}`, { name: 'final.pdf' })
    const onCard = await latest(client, 'cards', card, 'attachment.name')
    await client.post(`/api/attachments/${file}/move`, { pageId: page })
    expect((await client.del(`/api/cards/${card}`)).status).toBe(200)
    expect((await undo(client, { ids: [onCard.id] })).plan[0]).toMatchObject({ status: 'ready' })
    expect((await client.get(`/api/pages/${page}`)).body.attachments[0].filename).toBe('luz-marzo.pdf')
  })

  it('renames a file only with write access to where it is, in a workspace the actor is in', async () => {
    const { client, workspaceId } = await signUp(h, 'Permisos de nombres')
    const { projectId, columns } = await seedBoard(client, workspaceId)
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Tarea' })).body.id as string
    const page = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Notas' })).body.id as string
    const onCard = (await client.upload(`/api/cards/${card}/attachments`, 'x', { name: 'a.txt', type: 'text/plain' })).body.id as string
    const onPage = (await client.upload(`/api/pages/${page}/attachments`, 'x', { name: 'b.txt', type: 'text/plain' })).body.id as string
    const docs = await agent(client, workspaceId, ['docs:read', 'docs:write'])
    const reader = await agent(client, workspaceId, ['tasks:read', 'docs:read'])
    expect((await docs.patch(`/api/attachments/${onCard}`, { name: 'c.txt' })).status).toBe(403)
    expect((await docs.patch(`/api/attachments/${onPage}`, { name: 'c.txt' })).status).toBe(200)
    expect((await reader.patch(`/api/attachments/${onPage}`, { name: 'd.txt' })).status).toBe(403)
    const stranger = await signUp(h, 'Ajeno')
    expect((await stranger.client.patch(`/api/attachments/${onCard}`, { name: 'e.txt' })).status).toBe(404)
    expect((await client.patch(`/api/attachments/${crypto.randomUUID()}`, { name: 'f.txt' })).status).toBe(404)
  })

  it('counts in the plan what undoing a newer deletion brings back from the trash', async () => {
    const { client, workspaceId } = await signUp(h, 'De vuelta')
    const { projectId, columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId, ['tasks:read', 'tasks:write', 'docs:read', 'docs:write', 'organize'])
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Origen' })).body.id as string
    const page = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Carpeta' })).body.id as string
    const file = (await bot.upload(`/api/cards/${card}/attachments`, 'x', { name: 'x.txt', type: 'text/plain' })).body.id as string
    await bot.patch(`/api/pages/${page}`, { title: 'Carpeta del agente' })
    await bot.post(`/api/attachments/${file}/move`, { pageId: page })
    await bot.del(`/api/pages/${page}`)
    const since = (await historyOf(client, 'cards', card)).findLast((e) => e.kind === 'attachment.created')!
    // The page and the file in it are in the trash now, but undoing the deletion first brings them back.
    const plan = (await undo(client, { since: since.id, dryRun: true })).plan
    expect(plan.map((p) => [p.kind, p.status, p.entityTitle])).toEqual([
      ['page.deleted', 'ready', 'Carpeta del agente'],
      ['attachment.moved', 'ready', 'Carpeta del agente'],
      ['attachment.moved', 'unchanged', 'Origen'],
      ['page.title', 'ready', 'Carpeta del agente'],
      ['attachment.created', 'ready', 'Origen'],
    ])
    const done = await undo(client, { since: since.id })
    expect(done).toMatchObject({ undone: 4, skipped: 0, failed: 0 })
    expect((await client.get(`/api/pages/${page}`)).body).toMatchObject({ title: 'Carpeta', attachments: [] })
    expect((await client.get(`/api/cards/${card}`)).body.attachmentList).toEqual([])
  })

  it('asks first when undoing would drop what someone did since in another place', async () => {
    const { client, workspaceId } = await signUp(h, 'Otro sitio')
    const { projectId, boardId, columns } = await seedBoard(client, workspaceId)
    const other = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId, ['tasks:read', 'tasks:write', 'docs:read', 'docs:write', 'organize'])
    const old = (await client.post(`/api/boards/${boardId}/labels`, { name: 'Antigua', color: 'tomato' })).body.id as string
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Viajera', labelIds: [old] })).body.id as string

    // Labels a person put on the card on its new board would go if the move were undone.
    await bot.post(`/api/cards/${card}/move`, { columnId: other.columns[0]!.id, index: 0 })
    const moved = await latest(client, 'cards', card, 'card.moved')
    const fresh = (await client.post(`/api/boards/${other.boardId}/labels`, { name: 'Nueva', color: 'jade' })).body.id as string
    await client.patch(`/api/cards/${card}`, { labelIds: [fresh] })
    const asked = await undo(client, { ids: [moved.id] })
    expect(asked).toMatchObject({ applied: false, plan: [{ status: 'conflict', changedBy: { kind: 'user', name: 'Otro sitio' } }] })
    expect((await client.get(`/api/cards/${card}`)).body.board.id).toBe(other.boardId)
    expect((await undo(client, { ids: [moved.id], conflicts: 'force' })).undone).toBe(1)
    const back = (await client.get(`/api/cards/${card}`)).body
    expect(back.board.id).toBe(boardId)
    expect(back.labels.map((l: { id: string }) => l.id)).toEqual([old])

    // A file the agent attached and moved, that a person then moved elsewhere: undoing the upload asks first.
    const page = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Primero' })).body.id as string
    const later = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Después' })).body.id as string
    const file = (await bot.upload(`/api/cards/${card}/attachments`, 'x', { name: 'x.txt', type: 'text/plain' })).body.id as string
    const uploaded = await latest(client, 'cards', card, 'attachment.created')
    await bot.post(`/api/attachments/${file}/move`, { pageId: page })
    await client.post(`/api/attachments/${file}/move`, { pageId: later })
    expect((await undo(client, { ids: [uploaded.id] })).plan[0]).toMatchObject({ status: 'conflict', changedBy: { kind: 'user', name: 'Otro sitio' } })
    expect((await client.get(`/api/pages/${later}`)).body.attachments.map((a: { id: string }) => a.id)).toEqual([file])
  })

  it('counts the subpages that undoing the deletion of their page brings back', async () => {
    const { client, workspaceId } = await signUp(h, 'Subpáginas')
    const { projectId } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId, ['tasks:read', 'tasks:write', 'docs:read', 'docs:write', 'organize'])
    const top = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Manual' })).body.id as string
    const sub = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Instalar', parentId: top })).body.id as string
    await bot.patch(`/api/pages/${sub}`, { title: 'Instalar (revisado)' })
    await bot.del(`/api/pages/${top}`)
    // The subpage is in the trash with its page, out of reach of its history: read it in the database.
    const edit = h.db.select({ id: history.id }).from(history).where(and(eq(history.entityId, sub), eq(history.kind, 'page.title'))).get()!
    const plan = (await undo(client, { since: edit.id, dryRun: true })).plan
    expect(plan.map((p) => [p.kind, p.status])).toEqual([
      ['page.deleted', 'ready'],
      ['page.title', 'ready'],
    ])
    expect(await undo(client, { since: edit.id })).toMatchObject({ undone: 2, failed: 0 })
    expect((await client.get(`/api/pages/${sub}`)).body).toMatchObject({ title: 'Instalar', parentId: top })
  })

  it('checks what comes back from the trash against what was kept there, before undoing older changes', async () => {
    const { client, workspaceId } = await signUp(h, 'Guardado')
    const { projectId, boardId, columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId, ['tasks:read', 'tasks:write', 'docs:read', 'docs:write', 'organize'])

    // A page the agent renamed and rewrote, that a person renamed and rewrote after, and the agent deleted.
    const page = (await client.post(`/api/projects/${projectId}/pages`, { title: 'A', content: 'Uno.' })).body.id as string
    await bot.patch(`/api/pages/${page}`, { title: 'B' })
    const renamed = await latest(client, 'pages', page, 'page.title')
    await bot.patch(`/api/pages/${page}`, { content: 'Dos.', baseVersion: (await client.get(`/api/pages/${page}`)).body.version })
    await client.patch(`/api/pages/${page}`, { title: 'C', content: 'Tres.', baseVersion: (await client.get(`/api/pages/${page}`)).body.version })
    await bot.del(`/api/pages/${page}`)
    const pagePlan = (await undo(client, { since: renamed.id, dryRun: true })).plan
    expect(pagePlan.map((p) => [p.kind, p.status, p.status === 'conflict' ? p.current : undefined])).toEqual([
      ['page.deleted', 'ready', undefined],
      ['page.content', 'conflict', 'Tres.'],
      ['page.title', 'conflict', 'C'],
    ])
    expect(pagePlan[2]).toMatchObject({ entityTitle: 'C', changedBy: { kind: 'user', name: 'Guardado' } })
    // Asked first, nothing is undone: the page stays in the trash.
    expect(await undo(client, { since: renamed.id })).toMatchObject({ applied: false, undone: 0 })
    expect((await client.get(`/api/pages/${page}`)).status).toBe(404)

    // The same for a card, its labels and the items of its checklists.
    const old = (await client.post(`/api/boards/${boardId}/labels`, { name: 'Vieja', color: 'tomato' })).body.id as string
    const fresh = (await client.post(`/api/boards/${boardId}/labels`, { name: 'Nueva', color: 'jade' })).body.id as string
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'A', description: 'Uno', labelIds: [old] })).body.id as string
    const list = (await client.post(`/api/cards/${card}/checklists`, { title: 'Pasos' })).body.id as string
    const item = (await client.post(`/api/checklists/${list}/items`, { text: 'Leer' })).body.id as string
    await bot.patch(`/api/cards/${card}`, { title: 'B' })
    const retitled = await latest(client, 'cards', card, 'card.title')
    await bot.patch(`/api/cards/${card}`, { description: 'Dos' })
    await bot.patch(`/api/checklist-items/${item}`, { text: 'Leerlo' })
    await bot.patch(`/api/checklist-items/${item}`, { done: true })
    await bot.patch(`/api/cards/${card}`, { labelIds: [fresh] })
    await client.patch(`/api/cards/${card}`, { title: 'C', description: 'Tres', labelIds: [] })
    await client.patch(`/api/checklist-items/${item}`, { text: 'Leerlo ya' })
    await bot.del(`/api/cards/${card}`)
    const cardPlan = (await undo(client, { since: retitled.id, dryRun: true })).plan
    expect(cardPlan.map((p) => [p.kind, p.status])).toEqual([
      ['card.deleted', 'ready'],
      ['card.labels', 'conflict'],
      ['item.done', 'ready'],
      ['item.text', 'conflict'],
      ['card.description', 'conflict'],
      ['card.title', 'conflict'],
    ])
    expect(await undo(client, { since: retitled.id })).toMatchObject({ applied: false, undone: 0 })
    expect((await client.get(`/api/cards/${card}`)).status).toBe(404)
    // Skipping what someone changed since undoes the rest, as planned.
    expect(await undo(client, { since: retitled.id, conflicts: 'skip' })).toMatchObject({ applied: true, undone: 2, skipped: 4, failed: 0 })
    const back = (await client.get(`/api/cards/${card}`)).body
    expect(back).toMatchObject({ title: 'C', description: 'Tres', labels: [] })
    expect(back.checklists[0].items[0]).toMatchObject({ text: 'Leerlo ya', done: false })
  })

  it('finds the old places that undoing a newer deletion brings back from the trash', async () => {
    const { client, workspaceId } = await signUp(h, 'Sitios de vuelta')
    const { projectId, columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId, ['tasks:read', 'tasks:write', 'docs:read', 'docs:write', 'organize'])
    const make = async (title: string, parentId?: string) => (await client.post(`/api/projects/${projectId}/pages`, { title, ...(parentId ? { parentId } : {}) })).body.id as string
    const top = await make('Manual')
    const first = await make('Primera', top)
    const second = await make('Segunda', top)
    const inside = await make('Dentro', first)
    const outside = await make('Fuera', first)
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Destino' })).body.id as string
    const file = (await client.upload(`/api/pages/${first}/attachments`, 'x', { name: 'x.txt', type: 'text/plain' })).body.id as string

    // Moved within the page the agent then deleted, out of it, and a file taken out of it.
    await bot.post(`/api/pages/${inside}/move`, { parentId: second, index: 0 })
    const moved = await latest(client, 'pages', inside, 'page.moved')
    await bot.post(`/api/pages/${outside}/move`, { parentId: null, index: 0 })
    await bot.post(`/api/attachments/${file}/move`, { cardId: card })
    await bot.del(`/api/pages/${top}`)

    // Their old places come back with the page before the moves are undone.
    const plan = (await undo(client, { since: moved.id, dryRun: true })).plan
    expect(plan.map((p) => p.kind)).toEqual(['page.deleted', 'attachment.moved', 'attachment.moved', 'page.moved', 'page.moved'])
    expect(plan.map((p) => p.status).sort()).toEqual(['ready', 'ready', 'ready', 'ready', 'unchanged'])
    expect(await undo(client, { since: moved.id })).toMatchObject({ applied: true, undone: 4, skipped: 0, failed: 0 })
    expect((await client.get(`/api/pages/${inside}`)).body.parentId).toBe(first)
    expect((await client.get(`/api/pages/${outside}`)).body.parentId).toBe(first)
    expect((await client.get(`/api/pages/${first}`)).body.attachments.map((a: { id: string }) => a.id)).toEqual([file])
  })

  it('asks first about what someone did to what comes back from the trash, under it too', async () => {
    const { client, workspaceId } = await signUp(h, 'Bajo la papelera')
    const { projectId, boardId, columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId, ['tasks:read', 'tasks:write', 'docs:read', 'docs:write', 'organize'])

    // Pages the agent made, one of them renamed by a person, then deleted by the agent.
    const top = (await bot.post(`/api/projects/${projectId}/pages`, { title: 'Del agente' })).body.id as string
    const made = await latest(client, 'pages', top, 'page.created')
    const sub = (await bot.post(`/api/projects/${projectId}/pages`, { title: 'Debajo', parentId: top })).body.id as string
    await client.patch(`/api/pages/${sub}`, { title: 'Debajo, revisada' })
    await bot.del(`/api/pages/${top}`)
    const pagePlan = (await undo(client, { since: made.id, dryRun: true })).plan
    expect(pagePlan.map((p) => [p.kind, p.entityId, p.status])).toEqual([
      ['page.deleted', top, 'ready'],
      ['page.created', sub, 'conflict'],
      ['page.created', top, 'conflict'],
    ])
    expect(pagePlan[2]).toMatchObject({ changedBy: { kind: 'user', name: 'Bajo la papelera' } })
    expect(await undo(client, { since: made.id })).toMatchObject({ applied: false, undone: 0 })
    expect((await client.get(`/api/pages/${top}`)).status).toBe(404)

    // A checklist the agent made on a card, with an item a person changed, then the card deleted.
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Con lista' })).body.id as string
    const list = (await bot.post(`/api/cards/${card}/checklists`, { title: 'Pasos' })).body.id as string
    const listed = await latest(client, 'cards', card, 'checklist.created')
    const item = (await client.post(`/api/checklists/${list}/items`, { text: 'Leer' })).body.id as string
    await client.patch(`/api/checklist-items/${item}`, { done: true })
    await bot.del(`/api/cards/${card}`)
    expect((await undo(client, { since: listed.id, dryRun: true })).plan.map((p) => [p.kind, p.status])).toEqual([
      ['card.deleted', 'ready'],
      ['checklist.created', 'conflict'],
    ])

    // A card whose new label someone deleted while it was in the trash comes back without it.
    const old = (await client.post(`/api/boards/${boardId}/labels`, { name: 'Vieja', color: 'tomato' })).body.id as string
    const fresh = (await client.post(`/api/boards/${boardId}/labels`, { name: 'Nueva', color: 'jade' })).body.id as string
    const labelled = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Etiquetada', labelIds: [old] })).body.id as string
    await bot.patch(`/api/cards/${labelled}`, { labelIds: [fresh] })
    const relabel = await latest(client, 'cards', labelled, 'card.labels')
    await bot.del(`/api/cards/${labelled}`)
    expect((await client.del(`/api/labels/${fresh}`)).status).toBeLessThan(300)
    expect((await undo(client, { since: relabel.id, dryRun: true })).plan.map((p) => [p.kind, p.status, p.status === 'conflict' ? p.current : undefined])).toEqual([
      ['card.deleted', 'ready', undefined],
      ['card.labels', 'conflict', []],
    ])
    expect(await undo(client, { since: relabel.id })).toMatchObject({ applied: false, undone: 0 })
    expect((await client.get(`/api/cards/${labelled}`)).status).toBe(404)
  })

  it('plans only the labels undoing can set, and takes away a file from wherever it went', async () => {
    const { client, workspaceId } = await signUp(h, 'Lo que queda')
    const { projectId, boardId, columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId, ['tasks:read', 'tasks:write', 'docs:read', 'docs:write', 'organize'])
    const label = async (name: string) => (await client.post(`/api/boards/${boardId}/labels`, { name, color: 'tomato' })).body.id as string
    const [old, middle, fresh] = [await label('Antes'), await label('En medio'), await label('Después')]
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Etiquetas', labelIds: [old] })).body.id as string
    await bot.patch(`/api/cards/${card}`, { labelIds: [middle] })
    const first = await latest(client, 'cards', card, 'card.labels')
    await bot.patch(`/api/cards/${card}`, { labelIds: [fresh] })
    // The label in between is deleted: undoing the newer change leaves the card with none, not with it.
    expect((await client.del(`/api/labels/${middle}`)).status).toBeLessThan(300)
    const plan = (await undo(client, { since: first.id, dryRun: true })).plan
    expect(plan.map((p) => [p.kind, p.status, p.status === 'conflict' ? p.current : undefined])).toEqual([
      ['card.labels', 'ready', undefined],
      ['card.labels', 'conflict', []],
    ])
    expect(await undo(client, { since: first.id })).toMatchObject({ applied: false, undone: 0 })
    expect((await client.get(`/api/cards/${card}`)).body.labels.map((l: { id: string }) => l.id)).toEqual([fresh])

    // A file the agent attached to a card and moved to a page goes, even once the card is gone.
    const holder = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Primero aquí' })).body.id as string
    const page = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Después aquí' })).body.id as string
    const file = (await bot.upload(`/api/cards/${holder}/attachments`, 'x', { name: 'x.txt', type: 'text/plain' })).body.id as string
    const uploaded = await latest(client, 'cards', holder, 'attachment.created')
    await bot.post(`/api/attachments/${file}/move`, { pageId: page })
    await client.del(`/api/cards/${holder}`)
    expect((await undo(client, { ids: [uploaded.id], dryRun: true })).plan[0]).toMatchObject({ status: 'ready' })
    expect(await undo(client, { ids: [uploaded.id] })).toMatchObject({ applied: true, undone: 1, failed: 0 })
    expect((await client.get(`/api/pages/${page}`)).body.attachments).toEqual([])
  })

  it('checks what is under a page where newer undone moves put it', async () => {
    const { client, workspaceId } = await signUp(h, 'Árbol simulado')
    const { projectId } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId, ['tasks:read', 'tasks:write', 'docs:read', 'docs:write', 'organize'])
    const outside = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Fuera' })).body.id as string
    const folder = (await bot.post(`/api/projects/${projectId}/pages`, { title: 'Carpeta del agente' })).body.id as string
    const made = await latest(client, 'pages', folder, 'page.created')
    await client.patch(`/api/pages/${outside}`, { title: 'Fuera, revisada' })
    await bot.post(`/api/pages/${outside}/move`, { parentId: folder, index: 0 })
    // The page a person edited leaves the agent's page before that one goes: nothing to ask about.
    const plan = (await undo(client, { since: made.id, dryRun: true })).plan
    expect(plan.map((p) => [p.kind, p.entityId, p.status])).toEqual([
      ['page.moved', outside, 'ready'],
      ['page.created', folder, 'ready'],
    ])
    expect(await undo(client, { since: made.id })).toMatchObject({ applied: true, undone: 2, skipped: 0, failed: 0 })
    expect((await client.get(`/api/pages/${outside}`)).body).toMatchObject({ title: 'Fuera, revisada', parentId: null })
    expect((await client.get(`/api/pages/${folder}`)).status).toBe(404)
  })

  it('never puts back anywhere else what a deletion took: it says its place is in the trash, and undoes it once that is back', async () => {
    const { client, workspaceId } = await signUp(h, 'Sitio perdido')
    const { projectId, columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId, ['tasks:read', 'tasks:write', 'docs:read', 'docs:write', 'organize'])

    // A page the agent moved and deleted, whose new parent a person deleted after.
    const first = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Primera' })).body.id as string
    const second = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Segunda' })).body.id as string
    const page = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Viajera', parentId: first })).body.id as string
    await bot.post(`/api/pages/${page}/move`, { parentId: second, index: 0 })
    const moved = await latest(client, 'pages', page, 'page.moved')
    await bot.del(`/api/pages/${page}`)
    const secondTrash = (await client.del(`/api/pages/${second}`)).body.trashId as string
    const pagePlan = (await undo(client, { since: moved.id, dryRun: true })).plan
    expect(pagePlan.map((p) => [p.kind, p.status, p.reason, p.trashKey])).toEqual([
      ['page.deleted', 'impossible', 'place_in_trash', `page:${second}`],
      ['page.moved', 'impossible', 'gone', undefined],
    ])
    expect(await undo(client, { since: moved.id })).toMatchObject({ applied: true, undone: 0, failed: 2 })
    expect((await client.get(`/api/pages/${page}`)).status).toBe(404)
    // Its parent back (the page deleted before it stays in the trash), undoing it all works.
    expect((await client.post(`/api/trash/${secondTrash}/restore`)).status).toBe(200)
    expect((await client.get(`/api/pages/${page}`)).status).toBe(404)
    expect(await undo(client, { since: moved.id })).toMatchObject({ applied: true, undone: 2, failed: 0 })
    expect((await client.get(`/api/pages/${page}`)).body.parentId).toBe(first)

    // A card the agent moved and deleted, whose new column a person deleted after.
    const card = (await client.post(`/api/columns/${columns[1]!.id}/cards`, { title: 'Movida' })).body.id as string
    await bot.post(`/api/cards/${card}/move`, { columnId: columns[2]!.id, index: 0 })
    const shifted = await latest(client, 'cards', card, 'card.moved')
    await bot.del(`/api/cards/${card}`)
    const columnTrash = (await client.del(`/api/columns/${columns[2]!.id}`)).body.trashId as string
    const cardPlan = (await undo(client, { since: shifted.id, dryRun: true })).plan
    expect(cardPlan.map((p) => [p.kind, p.status, p.reason, p.trashKey])).toEqual([
      ['card.deleted', 'impossible', 'place_in_trash', `column:${columns[2]!.id}`],
      ['card.moved', 'impossible', 'gone', undefined],
    ])
    expect((await client.post(`/api/trash/${columnTrash}/restore`)).status).toBe(200)
    expect(await undo(client, { since: shifted.id })).toMatchObject({ applied: true, undone: 2, failed: 0 })
    expect((await client.get(`/api/cards/${card}`)).body.column.id).toBe(columns[1]!.id)
  })

  it('plans the labels a card gets back when undoing its move to another board', async () => {
    const { client, workspaceId } = await signUp(h, 'Etiquetas de vuelta')
    const { boardId, columns } = await seedBoard(client, workspaceId)
    const other = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId, ['tasks:read', 'tasks:write', 'docs:read', 'docs:write', 'organize'])
    const old = (await client.post(`/api/boards/${boardId}/labels`, { name: 'Vieja', color: 'tomato' })).body.id as string
    const fresh = (await client.post(`/api/boards/${boardId}/labels`, { name: 'Nueva', color: 'jade' })).body.id as string
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Etiquetada', labelIds: [old] })).body.id as string
    await bot.patch(`/api/cards/${card}`, { labelIds: [fresh] })
    await bot.post(`/api/cards/${card}/move`, { columnId: other.columns[0]!.id, index: 0 })
    const relabel = await latest(client, 'cards', card, 'card.labels')
    // Undoing the move puts back the label it lost, so the label change before it is ready, not a conflict.
    const plan = (await undo(client, { since: relabel.id, dryRun: true })).plan
    expect(plan.map((p) => [p.kind, p.status])).toEqual([
      ['card.moved', 'ready'],
      ['card.labels', 'ready'],
    ])
    expect(await undo(client, { since: relabel.id, conflicts: 'skip' })).toMatchObject({ undone: 2, skipped: 0, failed: 0 })
    const back = (await client.get(`/api/cards/${card}`)).body
    expect(back.board.id).toBe(boardId)
    expect(back.labels.map((l: { id: string }) => l.id)).toEqual([old])
  })

  it('asks about the labels a card coming back from the trash has, before undoing its move', async () => {
    const { client, workspaceId } = await signUp(h, 'Etiquetas en la papelera')
    const { columns } = await seedBoard(client, workspaceId)
    const other = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId, ['tasks:read', 'tasks:write', 'docs:read', 'docs:write', 'organize'])
    const card = (await client.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'De viaje' })).body.id as string
    await bot.post(`/api/cards/${card}/move`, { columnId: other.columns[0]!.id, index: 0 })
    const moved = await latest(client, 'cards', card, 'card.moved')
    // A person labels it on its new board, then the agent deletes it.
    const label = (await client.post(`/api/boards/${other.boardId}/labels`, { name: 'Allí', color: 'jade' })).body.id as string
    await client.patch(`/api/cards/${card}`, { labelIds: [label] })
    await bot.del(`/api/cards/${card}`)
    const plan = (await undo(client, { since: moved.id, dryRun: true })).plan
    expect(plan.map((p) => [p.kind, p.status, p.status === 'conflict' ? p.current : undefined])).toEqual([
      ['card.deleted', 'ready', undefined],
      ['card.moved', 'conflict', [label]],
    ])
    // Asked first: nothing changes.
    expect(await undo(client, { since: moved.id })).toMatchObject({ applied: false, undone: 0 })
    expect((await client.get(`/api/cards/${card}`)).status).toBe(404)
  })

  it('leaves out of a page what older undone changes in the same batch take away first', async () => {
    const { client, workspaceId } = await signUp(h, 'Árbol sin ella')
    const { projectId } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId, ['tasks:read', 'tasks:write', 'docs:read', 'docs:write', 'organize'])
    const folder = (await bot.post(`/api/projects/${projectId}/pages`, { title: 'Carpeta del agente' })).body.id as string
    const page = (await client.post(`/api/projects/${projectId}/pages`, { title: 'Nota', parentId: folder })).body.id as string
    await client.patch(`/api/pages/${page}`, { title: 'Nota, revisada' })
    await bot.post(`/api/pages/${page}/move`, { parentId: null, index: 0 })
    const ids = [
      (await latest(client, 'pages', page, 'page.moved')).id,
      (await latest(client, 'pages', page, 'page.created')).id,
      (await latest(client, 'pages', folder, 'page.created')).id,
    ]
    // Undoing its creation takes the person's page away, with their own edit, before the agent's page goes.
    const plan = (await undo(client, { ids, dryRun: true })).plan
    expect(plan.map((p) => [p.kind, p.entityId, p.status])).toEqual([
      ['page.moved', page, 'ready'],
      ['page.created', page, 'ready'],
      ['page.created', folder, 'ready'],
    ])
    expect(await undo(client, { ids })).toMatchObject({ applied: true, undone: 3, skipped: 0, failed: 0 })
    expect((await client.get(`/api/pages/${page}`)).status).toBe(404)
    expect((await client.get(`/api/pages/${folder}`)).status).toBe(404)
  })
})

describe('undoing everything an agent did from a change on', () => {
  it('goes in batches of 500, says how many are left, and never leaves out the change chosen', async () => {
    const { client, workspaceId } = await signUp(h, 'Muchos cambios')
    const { columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId)
    // 562 changes: the card, two checklists and 559 items.
    const card = (await bot.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Muchas listas' })).body.id as string
    const lists: string[] = []
    for (const title of ['Uno', 'Dos']) lists.push((await bot.post(`/api/cards/${card}/checklists`, { title })).body.id)
    for (let i = 0; i < 559; i++) await bot.post(`/api/checklists/${lists[i % 2]}/items`, { text: `Paso ${i + 1}` })
    // Far down its history: read it where it is kept.
    const created = h.db.select({ id: history.id }).from(history).where(and(eq(history.entityId, card), eq(history.kind, 'card.created'))).get()!

    const first = await undo(client, { since: created.id, dryRun: true })
    expect([first.plan.length, first.remaining]).toEqual([500, 62])
    expect(first.plan.map((p) => p.entryId)).not.toContain(created.id)
    expect(await undo(client, { ids: first.plan.map((p) => p.entryId) })).toMatchObject({ applied: true, undone: 500 })

    // The next batch goes on from where the first ended, with the change chosen last. What the
    // first batch undid doesn't count as someone changing the card since.
    const next = await undo(client, { since: created.id, until: first.plan.at(-1)!.entryId, dryRun: true })
    expect([next.plan.length, next.remaining]).toEqual([62, 0])
    expect(next.plan.at(-1)).toMatchObject({ entryId: created.id, status: 'ready' })
    expect(next.plan.filter((p) => p.status !== 'ready')).toEqual([])
    expect(await undo(client, { ids: next.plan.map((p) => p.entryId) })).toMatchObject({ applied: true, undone: 62, skipped: 0, failed: 0 })
    expect((await client.get(`/api/cards/${card}`)).status).toBe(404)

    // An end from elsewhere, or without a start, is refused.
    const other = await signUp(h, 'Otro espacio')
    const theirs = (await seedBoard(other.client, other.workspaceId)).columns[0]!.id
    const stranger = (await other.client.post(`/api/columns/${theirs}/cards`, { title: 'Suya' })).body.id as string
    const elsewhere = await latest(other.client, 'cards', stranger, 'card.created')
    expect((await client.post('/api/history/undo', { since: created.id, until: elsewhere.id, dryRun: true })).status).toBe(404)
    expect((await client.post('/api/history/undo', { ids: [created.id], until: created.id })).status).toBe(400)
  }, 60_000)

  it('says what the agent changed in projects, boards, columns and labels, which it leaves as it is, and where that is in the trash', async () => {
    const { client, workspaceId } = await signUp(h, 'Estructura')
    const { projectId, boardId, columns } = await seedBoard(client, workspaceId)
    const token = (await client.post('/api/tokens', { name: 'Ordenador', workspaceId, scopes: ['tasks:read', 'tasks:write'], expiresInDays: 30 })).body
    expect((await client.patch(`/api/tokens/${token.id}`, { organize: true })).status).toBe(200)
    const bot = new Client(h, token.token)
    // Before the change chosen, and by someone else: not told.
    await bot.post(`/api/boards/${boardId}/labels`, { name: 'Antes', color: 'sky' })
    const card = (await bot.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Primera' })).body.id as string
    const anchor = await latest(client, 'cards', card, 'card.created')
    await client.post(`/api/boards/${boardId}/labels`, { name: 'Mía', color: 'grass' })

    const column = (await bot.post(`/api/boards/${boardId}/columns`, { name: 'Revisión' })).body.id as string
    await bot.patch(`/api/columns/${column}`, { name: 'En revisión' })
    await bot.patch(`/api/columns/${column}`, { index: 0 })
    const label = (await bot.post(`/api/boards/${boardId}/labels`, { name: 'Bloqueada', color: 'tomato' })).body.id as string
    expect((await bot.del(`/api/columns/${columns[1]!.id}`)).status).toBe(200)
    const board = (await bot.post(`/api/projects/${projectId}/boards`, { name: 'Otro' })).body.id as string
    // Its name as the person knows it now.
    await client.patch(`/api/boards/${board}`, { name: 'Otro, renombrado' })
    await bot.patch(`/api/cards/${card}`, { title: 'Primera, editada' })

    const planned = await undo(client, { since: anchor.id, dryRun: true })
    expect(planned.plan.map((p) => p.kind)).toEqual(['card.title', 'card.created'])
    expect(planned).toMatchObject({ remaining: 0, leftMore: 0 })
    expect(planned.left).toEqual([
      { entityType: 'column', entityId: column, title: 'En revisión', actions: ['created', 'updated', 'moved'] },
      { entityType: 'label', entityId: label, title: 'Bloqueada', actions: ['created'] },
      { entityType: 'column', entityId: columns[1]!.id, title: columns[1]!.name, actions: ['deleted'], trashKey: `column:${columns[1]!.id}` },
      { entityType: 'board', entityId: board, title: 'Otro, renombrado', actions: ['created'] },
    ])
    // The key leads to it in the trash.
    expect((await client.get(`/api/workspaces/${workspaceId}/trash/column:${columns[1]!.id}`)).body.node).toMatchObject({ key: `column:${columns[1]!.id}` })

    // Undoing says the same, and leaves them as they are.
    const done = await undo(client, { since: anchor.id })
    expect(done).toMatchObject({ applied: true, undone: 2 })
    expect(done.left).toEqual(planned.left)
    expect((await client.get(`/api/boards/${boardId}`)).body.columns.map((c: { name: string }) => c.name)[0]).toBe('En revisión')

    // One by one, nothing of this is told.
    const one = await undo(client, { ids: [anchor.id], dryRun: true })
    expect([one.left, one.remaining]).toEqual([undefined, undefined])
  })

  it('tells at most 50 things it leaves, and how many more', async () => {
    const { client, workspaceId } = await signUp(h, 'Muchas etiquetas')
    const { boardId, columns } = await seedBoard(client, workspaceId)
    const bot = await agent(client, workspaceId)
    const card = (await bot.post(`/api/columns/${columns[0]!.id}/cards`, { title: 'Etiquetada' })).body.id as string
    const anchor = await latest(client, 'cards', card, 'card.created')
    for (let i = 0; i < 53; i++) await bot.post(`/api/boards/${boardId}/labels`, { name: `E${i + 1}`, color: 'tomato' })
    const planned = await undo(client, { since: anchor.id, dryRun: true })
    expect([planned.left?.length, planned.leftMore]).toEqual([50, 3])
    expect(planned.left?.[0]).toMatchObject({ title: 'E1' })
  })
})
