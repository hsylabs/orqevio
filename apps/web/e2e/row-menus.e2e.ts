import type { Locator, Page } from '@playwright/test'
import { expect, test } from './helpers'

// A page or a board is renamed, given an icon, moved or deleted from any list that shows it — the
// project page, Home, the sidebar, a page's subpages — through the «⋯» beside its row, as from
// inside it.

/** How much it shows: 0 hidden, 1 seen. */
const opacity = (element: Locator) => element.evaluate((e) => getComputedStyle(e).opacity)

/** A project with a board and two pages, made through the API. */
async function project(page: Page) {
  const workspace = (await (await page.request.post('/api/workspaces', { data: { name: 'Filas E2E' } })).json()) as { id: string }
  const made = (await (await page.request.post(`/api/workspaces/${workspace.id}/projects`, { data: { name: 'Casa' } })).json()) as { id: string }
  const board = (await (await page.request.post(`/api/projects/${made.id}/boards`, { data: { name: 'Obras' } })).json()) as { id: string }
  const newPage = async (title: string, parentId: string | null = null) =>
    ((await (await page.request.post(`/api/projects/${made.id}/pages`, { data: { title, parentId } })).json()) as { id: string }).id
  const plan = await newPage('Plan')
  const notes = await newPage('Notas')
  const read = async (id: string) => (await (await page.request.get(`/api/pages/${id}`)).json()) as { title: string; icon: string | null; parentId: string | null }
  return { workspaceId: workspace.id, projectId: made.id, boardId: board.id, plan, notes, newPage, read }
}

test('from the project page: a page renamed, given an icon and moved; a board renamed and deleted', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const { workspaceId, projectId, boardId, plan, notes, read } = await project(page)
  await page.goto(`/w/${workspaceId}/p/${projectId}`)
  const main = page.getByRole('main')
  const row = (name: string) => main.getByRole('button', { name: `Acciones de ${name}` }).first()

  // Shown when its row is pointed at, not before.
  await expect.poll(() => opacity(row('Plan'))).toBe('0')
  await main.getByRole('link', { name: /Plan/ }).first().hover()
  await expect.poll(() => opacity(row('Plan'))).toBe('1')
  await row('Plan').click()
  await page.screenshot({ path: testInfo.outputPath('row-menu-page.png') })
  await page.getByRole('menuitem', { name: 'Renombrar' }).click()
  const prompt = page.getByRole('dialog', { name: 'Renombrar página' })
  await prompt.getByLabel('Título de la página').fill('Plan de obra')
  await prompt.getByRole('button', { name: 'Guardar' }).click()
  await expect(main.getByRole('link', { name: /Plan de obra/ }).first()).toBeVisible()
  await expect.poll(async () => (await read(plan)).title).toBe('Plan de obra')
  // The sidebar says so too.
  await expect(page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Plan de obra' })).toBeVisible()

  await row('Plan de obra').click()
  await page.getByRole('menuitem', { name: 'Cambiar icono' }).click()
  await page.getByRole('dialog', { name: 'Cambiar icono' }).getByRole('button', { name: 'Usar 🚀' }).click()
  await expect.poll(async () => (await read(plan)).icon).toBe('🚀')

  await row('Plan de obra').click()
  await page.getByRole('menuitem', { name: 'Mover a…' }).click()
  await page.getByRole('dialog', { name: 'Mover página' }).getByRole('button', { name: /Notas/ }).click()
  await expect.poll(async () => (await read(plan)).parentId).toBe(notes)
  await expect(main.getByText('1 subpágina')).toBeVisible()

  // A board, from its tile.
  await main.getByRole('link', { name: /Obras/ }).hover()
  await row('Obras').click()
  await page.getByRole('menuitem', { name: 'Renombrar' }).click()
  const boardPrompt = page.getByRole('dialog', { name: 'Renombrar tablero' })
  await boardPrompt.getByLabel('Nombre').fill('Reformas')
  await boardPrompt.getByRole('button', { name: 'Guardar' }).click()
  await expect(main.getByRole('link', { name: /Reformas/ })).toBeVisible()
  await row('Reformas').click()
  await page.getByRole('menuitem', { name: 'Eliminar tablero' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar tablero' }).click()
  await expect(main.getByRole('link', { name: /Reformas/ })).toHaveCount(0)
  expect((await page.request.get(`/api/boards/${boardId}`)).status()).toBe(404)
})

test('from the sidebar with the keyboard, and from a page’s subpages and Home', async ({ page }) => {
  const { workspaceId, plan, notes, newPage, read } = await project(page)
  const child = await newPage('Presupuesto', plan)
  await page.goto(`/w/${workspaceId}/d/${plan}`)
  const nav = page.getByRole('navigation', { name: 'Navegación principal' })

  // The sidebar: Tab from a row's link reaches its «⋯», which shows once it has the focus.
  await nav.getByRole('link', { name: 'Notas' }).focus()
  await page.keyboard.press('Tab')
  const notesMenu = nav.getByRole('button', { name: 'Acciones de Notas' })
  await expect(notesMenu).toBeFocused()
  await expect.poll(() => opacity(notesMenu)).toBe('1')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitem', { name: 'Renombrar' })).toBeFocused()
  await page.keyboard.press('Enter')
  const prompt = page.getByRole('dialog', { name: 'Renombrar página' })
  await prompt.getByLabel('Título de la página').fill('Notas sueltas')
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await read(notes)).title).toBe('Notas sueltas')

  // The subpages at the foot of a page.
  const footer = page.getByRole('main').locator('footer')
  await footer.getByRole('link', { name: /Presupuesto/ }).hover()
  await footer.getByRole('button', { name: 'Acciones de Presupuesto' }).click()
  await page.getByRole('menuitem', { name: 'Eliminar página' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar página' }).click()
  await expect(footer.getByRole('link', { name: /Presupuesto/ })).toHaveCount(0)
  expect((await page.request.get(`/api/pages/${child}`)).status()).toBe(404)

  // Home's recent pages: a new subpage from there opens it, its title ready to be written.
  await page.goto(`/w/${workspaceId}`)
  const recent = page.getByRole('main').getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Acciones de Notas sueltas' }) })
  await recent.hover()
  await recent.getByRole('button', { name: 'Acciones de Notas sueltas' }).click()
  await page.getByRole('menuitem', { name: 'Nueva subpágina' }).click()
  await expect(page).toHaveURL(/\/d\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('textbox', { name: 'Título de la página' })).toBeFocused()
})

test.describe('on a phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('the «⋯» of a row shows without pointing at it, and opens with a tap', async ({ page }) => {
    const { workspaceId, projectId } = await project(page)
    await page.goto(`/w/${workspaceId}/p/${projectId}`)
    const menu = page.getByRole('main').getByRole('button', { name: 'Acciones de Plan' }).first()
    await expect(menu).toBeVisible()
    expect(await opacity(menu)).toBe('1')
    await menu.tap()
    await expect(page.getByRole('menuitem', { name: 'Renombrar' })).toBeVisible()
  })
})
