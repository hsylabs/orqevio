import type { APIRequestContext, Locator, Page } from '@playwright/test'
import { expect, test } from './helpers'

// A page or a card's description changed elsewhere (an agent, another tab) is read again whole;
// whoever was writing in it stays where they were, and what a dialog of the «/» menu writes goes
// there too, not at the end of the text.

/** A workspace with a project, made through the API, and an agent allowed to write in it. */
async function workspaceWithAgent(page: Page) {
  const workspace = (await (await page.request.post('/api/workspaces', { data: { name: 'Cursor E2E' } })).json()) as { id: string }
  const project = (await (await page.request.post(`/api/workspaces/${workspace.id}/projects`, { data: { name: 'Notas' } })).json()) as { id: string }
  const scopes = ['docs:read', 'docs:write', 'tasks:read', 'tasks:write']
  const token = await page.request.post('/api/tokens', { data: { name: 'Claude', workspaceId: workspace.id, scopes, expiresInDays: null } })
  expect(token.status(), await token.text()).toBe(201)
  return { workspaceId: workspace.id, projectId: project.id, auth: { Authorization: `Bearer ${((await token.json()) as { token: string }).token}` } }
}

async function newPage(page: Page, content: string) {
  const ws = await workspaceWithAgent(page)
  const created = await page.request.post(`/api/projects/${ws.projectId}/pages`, { data: { title: 'Plan', content } })
  expect(created.status(), await created.text()).toBe(201)
  return { ...ws, pageId: ((await created.json()) as { id: string }).id }
}

/** Writes in the page as the agent would: the whole text, over the version it read. */
async function agentWritesPage(request: APIRequestContext, baseURL: string, auth: Record<string, string>, pageId: string, change: (content: string) => string) {
  const current = (await (await request.get(`${baseURL}/api/pages/${pageId}`, { headers: auth })).json()) as { content: string; version: number }
  const res = await request.patch(`${baseURL}/api/pages/${pageId}`, { headers: auth, data: { content: change(current.content), baseVersion: current.version } })
  expect(res.status(), await res.text()).toBe(200)
}

/**
 * Puts the caret `fromEnd` characters before the end of the line that says `line`, and waits for
 * the editor to have it there: it learns of a move a moment after the browser makes it.
 */
async function caretIn(page: Page, editor: Locator, line: string, fromEnd: number) {
  await editor.getByText(line, { exact: true }).click()
  await page.keyboard.press('End')
  for (let i = 0; i < fromEnd; i++) await page.keyboard.press('ArrowLeft')
  await expect
    .poll(() =>
      editor.evaluate((element) => {
        type Tiptap = { state: { selection: { $head: { parentOffset: number; parent: { textContent: string } } } } }
        const { $head } = (element as HTMLElement & { editor: Tiptap }).editor.state.selection
        return [$head.parent.textContent, $head.parentOffset]
      }),
    )
    .toEqual([line, line.length - fromEnd])
}

test('in a page, a paragraph an agent adds above leaves the cursor on its line', async ({ page, request, baseURL }) => {
  const { workspaceId, pageId, auth } = await newPage(page, 'Uno\n\nDos tres\n\nCuatro')
  const saved = async () => ((await (await page.request.get(`/api/pages/${pageId}`)).json()) as { content: string }).content.trim()
  await page.goto(`/w/${workspaceId}/d/${pageId}`)
  const editor = page.getByRole('textbox', { name: 'Contenido de la página' })
  await expect(editor).toContainText('Cuatro')
  await caretIn(page, editor, 'Dos tres', 5)

  await agentWritesPage(request, baseURL!, auth, pageId, (content) => `Nuevo arriba\n\n${content}`)
  await expect(editor).toContainText('Nuevo arriba')
  await page.keyboard.type('X')
  await expect.poll(saved).toBe('Nuevo arriba\n\nUno\n\nDosX tres\n\nCuatro')
})

test('in a card, a paragraph an agent adds above leaves the cursor on its line', async ({ page, request, baseURL }) => {
  const { workspaceId, projectId, auth } = await workspaceWithAgent(page)
  const boardId = ((await (await page.request.post(`/api/projects/${projectId}/boards`, { data: { name: 'Tareas' } })).json()) as { id: string }).id
  const columns = ((await (await page.request.get(`/api/boards/${boardId}`)).json()) as { columns: Array<{ id: string }> }).columns
  const card = (await (await page.request.post(`/api/columns/${columns[0]!.id}/cards`, { data: { title: 'Entrega' } })).json()) as { id: string }
  expect((await page.request.patch(`/api/cards/${card.id}`, { data: { description: 'Uno\n\nDos tres\n\nCuatro' } })).status()).toBe(200)
  const description = async () => ((await (await page.request.get(`/api/cards/${card.id}`)).json()) as { description: string }).description.trim()

  await page.goto(`/w/${workspaceId}/b/${boardId}?card=${card.id}`)
  const editor = page.getByRole('textbox', { name: 'Descripción de la tarjeta' })
  await expect(editor).toContainText('Cuatro')
  await caretIn(page, editor, 'Dos tres', 5)

  const current = (await (await request.get(`${baseURL}/api/cards/${card.id}`, { headers: auth })).json()) as { description: string; version: number }
  const res = await request.patch(`${baseURL}/api/cards/${card.id}`, { headers: auth, data: { description: `Nuevo arriba\n\n${current.description}`, baseVersion: current.version } })
  expect(res.status(), await res.text()).toBe(200)
  await expect(editor).toContainText('Nuevo arriba')
  await page.keyboard.type('X')
  await expect.poll(description).toBe('Nuevo arriba\n\nUno\n\nDosX tres\n\nCuatro')
})

test('a date chosen while an agent changed the page goes where the «/» was', async ({ page, request, baseURL }) => {
  const { workspaceId, pageId, auth } = await newPage(page, 'Uno\n\nEntrega\n\nFin')
  const saved = async () => ((await (await page.request.get(`/api/pages/${pageId}`)).json()) as { content: string }).content.trim()
  await page.clock.setFixedTime(new Date(2026, 2, 5, 10, 0))
  await page.goto(`/w/${workspaceId}/d/${pageId}`)
  const editor = page.getByRole('textbox', { name: 'Contenido de la página' })
  await expect(editor).toContainText('Fin')
  await caretIn(page, editor, 'Entrega', 0)
  await page.keyboard.type(' el /fecha')
  await expect(page.getByRole('option', { name: /Fecha/ })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Insertar una fecha' })
  await expect(dialog.getByRole('button', { name: 'Hoy', exact: true })).toBeFocused()
  // Saved without the «/fecha»: nothing of this person's is left to save, and a change from
  // elsewhere is read again at once.
  await expect.poll(saved).toBe('Uno\n\nEntrega el \n\nFin')

  await agentWritesPage(request, baseURL!, auth, pageId, (content) => `Nuevo arriba\n\n${content}`)
  // Under the open dialog, the page is hidden from assistive technology.
  await expect(page.getByRole('textbox', { name: 'Contenido de la página', includeHidden: true })).toContainText('Nuevo arriba')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect.poll(saved).toBe('Nuevo arriba\n\nUno\n\nEntrega el 5 de marzo de 2026\n\nFin')
})
