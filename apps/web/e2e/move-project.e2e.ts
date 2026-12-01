import type { Page } from '@playwright/test'
import { expect, settle, test } from './helpers'

// A board, or a page with its subpages, moved to another project of the workspace: from the board's
// «⋯» menu and from «Mover a…». Another tab sees it live, and it is undone from the notice (a
// board) or from the page's history.

async function twoProjects(page: Page, name: string) {
  const workspace = (await (await page.request.post('/api/workspaces', { data: { name } })).json()) as { id: string }
  const project = async (projectName: string) => ((await (await page.request.post(`/api/workspaces/${workspace.id}/projects`, { data: { name: projectName } })).json()) as { id: string }).id
  return { workspaceId: workspace.id, casa: await project('Casa'), trabajo: await project('Trabajo') }
}

const crumbs = (page: Page) => page.getByRole('navigation', { name: 'Ruta' })

test('a board goes to another project from its menu, with its cards; another tab sees it, and the notice undoes it', async ({ page, context, baseURL }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 860 })
  const { workspaceId, casa, trabajo } = await twoProjects(page, 'Mover tablero E2E')
  const board = ((await (await page.request.post(`/api/projects/${casa}/boards`, { data: { name: 'Obras' } })).json()) as { id: string }).id
  const { columns } = (await (await page.request.get(`/api/boards/${board}`)).json()) as { columns: Array<{ id: string }> }
  await page.request.post(`/api/columns/${columns[0]!.id}/cards`, { data: { title: 'Pintar el salón' } })
  const projectOf = async () => ((await (await page.request.get(`/api/boards/${board}`)).json()) as { projectId: string }).projectId

  // The other project's page, open in another tab.
  const other = await context.newPage()
  await settle(other, baseURL!)
  await other.goto(`/w/${workspaceId}/p/${trabajo}`)
  const there = other.getByRole('main').getByRole('link', { name: /Obras/ })
  await expect(other.getByRole('main')).toContainText('Trabajo')
  await expect(there).toHaveCount(0)

  await page.goto(`/w/${workspaceId}/b/${board}`)
  await expect(page.getByRole('button', { name: 'Pintar el salón' })).toBeVisible()
  await page.getByRole('button', { name: 'Acciones del tablero' }).click()
  await page.getByRole('menuitem', { name: 'Mover a otro proyecto…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Mover a otro proyecto' })
  await expect(dialog).toContainText('«Obras» se mueve con sus columnas, tarjetas y etiquetas.')
  // Only the other projects.
  await expect(dialog.getByRole('button', { name: 'Casa', exact: true })).toHaveCount(0)
  await dialog.screenshot({ path: testInfo.outputPath('1-mover-tablero.png'), animations: 'disabled' })
  await dialog.getByRole('button', { name: 'Trabajo', exact: true }).click()

  // There, with its card, said so where it shows.
  const notice = page.locator('[data-sonner-toast]', { hasText: 'Tablero movido a «Trabajo»' })
  await expect(notice).toBeVisible()
  await expect(crumbs(page).getByRole('link', { name: 'Trabajo' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pintar el salón' })).toBeVisible()
  expect(await projectOf()).toBe(trabajo)
  await expect(there).toBeVisible()

  // Undone from the notice: back in its project, there too.
  await notice.getByRole('button', { name: 'Deshacer' }).click()
  await expect(crumbs(page).getByRole('link', { name: 'Casa' })).toBeVisible()
  await expect.poll(projectOf).toBe(casa)
  await expect(there).toHaveCount(0)
})

test('a page goes to another project with its subpages from «Mover a…»; an open subpage follows live, and its history undoes it', async ({ page, context, baseURL }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 860 })
  const { workspaceId, casa, trabajo } = await twoProjects(page, 'Mover página E2E')
  const create = async (projectId: string, title: string, parentId?: string) =>
    ((await (await page.request.post(`/api/projects/${projectId}/pages`, { data: { title, ...(parentId && { parentId }) } })).json()) as { id: string }).id
  const plan = await create(casa, 'Plan')
  const notas = await create(casa, 'Notas', plan)
  const informe = await create(trabajo, 'Informe')
  const read = async (id: string) => (await (await page.request.get(`/api/pages/${id}`)).json()) as { projectId: string; parentId: string | null }

  // Its subpage, open in another tab: under Casa › Plan.
  const other = await context.newPage()
  await settle(other, baseURL!)
  await other.goto(`/w/${workspaceId}/d/${notas}`)
  await expect(crumbs(other).getByRole('link', { name: 'Casa' })).toBeVisible()

  await page.goto(`/w/${workspaceId}/d/${plan}`)
  await page.getByRole('button', { name: 'Acciones de la página' }).click()
  await page.getByRole('menuitem', { name: 'Mover a…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Mover página' })
  // Its own project first, without itself or what is below it; then the others.
  await expect(dialog.getByRole('group')).toHaveText([/^Casa/, /^Trabajo/])
  await expect(dialog.getByRole('group', { name: 'Casa' }).getByRole('button', { name: /Notas/ })).toHaveCount(0)
  await dialog.screenshot({ path: testInfo.outputPath('2-mover-pagina.png'), animations: 'disabled' })
  await dialog.getByRole('group', { name: 'Trabajo' }).getByRole('button', { name: /Informe/ }).click()
  await expect(page.locator('[data-sonner-toast]', { hasText: 'Página movida a «Trabajo»' })).toBeVisible()

  // Under «Informe», in Trabajo, with its subpage; the open subpage says so without reloading.
  expect(await read(plan)).toMatchObject({ projectId: trabajo, parentId: informe })
  expect((await read(notas)).projectId).toBe(trabajo)
  await expect(crumbs(page).getByRole('link', { name: 'Trabajo' })).toBeVisible()
  await expect(crumbs(other).getByRole('link', { name: 'Trabajo' })).toBeVisible()
  await expect(crumbs(other)).toContainText('Informe')

  // Its history says where it went, and undoing it brings it back to the top of Casa.
  await page.getByRole('button', { name: 'Acciones de la página' }).click()
  await page.getByRole('menuitem', { name: 'Historial' }).click()
  const history = page.getByRole('dialog', { name: 'Historial de «Plan»' })
  const moved = history.getByRole('listitem').filter({ hasText: 'la movió dentro de «Informe», en el proyecto «Trabajo»' })
  await expect(moved).toBeVisible()
  await moved.getByRole('button', { name: 'Deshacer', exact: true }).click()
  await expect.poll(async () => read(plan)).toMatchObject({ projectId: casa, parentId: null })
  expect((await read(notas)).projectId).toBe(casa)
  await expect(crumbs(other).getByRole('link', { name: 'Casa' })).toBeVisible()

  // Its subpage moved elsewhere to another project: it leaves the list of subpages shown here, live.
  const subpage = page.getByRole('main').getByRole('link', { name: /Notas/ })
  await page.keyboard.press('Escape')
  await expect(subpage).toBeVisible()
  expect((await page.request.post(`/api/pages/${notas}/move`, { data: { parentId: null, projectId: trabajo, index: 0 } })).status()).toBeLessThan(300)
  await expect(subpage).toHaveCount(0)
})
