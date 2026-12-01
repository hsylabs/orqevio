import type { Locator, Page } from '@playwright/test'
import { expect, slide, test } from './helpers'

// In the sidebar, projects, a project's boards and its pages are put in order by dragging their
// row: with a mouse, a finger or the keyboard. A page also goes into another, or out of it. The
// order is saved, shown in another tab at once and on the project's page, and can be undone.

/** Two projects: «Casa», with two boards and the pages «Plan» (holding «Presupuesto») and «Notas»; and «Trabajo». */
async function setUp(page: Page) {
  const workspace = (await (await page.request.post('/api/workspaces', { data: { name: 'Barra E2E' } })).json()) as { id: string }
  const newProject = async (name: string) => ((await (await page.request.post(`/api/workspaces/${workspace.id}/projects`, { data: { name } })).json()) as { id: string }).id
  const casa = await newProject('Casa')
  await newProject('Trabajo')
  for (const name of ['Obras', 'Compras']) await page.request.post(`/api/projects/${casa}/boards`, { data: { name } })
  const newPage = async (title: string, parentId: string | null = null) =>
    ((await (await page.request.post(`/api/projects/${casa}/pages`, { data: { title, parentId } })).json()) as { id: string }).id
  const plan = await newPage('Plan')
  const notas = await newPage('Notas')
  await newPage('Presupuesto', plan)
  type Overview = { projects: Array<{ name: string; boards: Array<{ name: string }>; pages: Array<{ id: string; title: string; parentId: string | null }> }> }
  const overview = async () => ((await (await page.request.get(`/api/workspaces/${workspace.id}/overview`)).json()) as Overview).projects
  const order = async () => (await overview()).map((p) => `${p.name}: ${p.boards.map((b) => b.name).join(', ')}`)
  const tree = async () => {
    const pages = (await overview()).find((p) => p.name === 'Casa')!.pages
    const title = (id: string | null) => pages.find((p) => p.id === id)?.title ?? '—'
    return pages.map((p) => `${title(p.parentId)} › ${p.title}`)
  }
  return { url: `/w/${workspace.id}`, casa, plan, notas, order, tree }
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navegación principal' })
/**
 * A row's link in the sidebar, by its text: a board's or a page's name also says its «Expand» and
 * «New subpage»; a project's starts with its monogram.
 */
const row = (page: Page, text: string) => nav(page).getByRole('link').filter({ hasText: new RegExp(`^.?${text}$`) })

/** Drags `from` with the mouse onto the upper half of `to`, in steps, as a hand does. */
async function drag(page: Page, from: Locator, to: Locator) {
  const a = (await from.boundingBox())!
  const b = (await to.boundingBox())!
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  for (let step = 1; step <= 10; step++) await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + ((b.y + 4 - (a.y + a.height / 2)) * step) / 10)
  await page.mouse.up()
}

test('projects and boards put in order with the mouse, without opening them; undone from the toast; seen in another tab and on the project page', async ({ page, context }) => {
  const { url, casa, order } = await setUp(page)
  const other = await context.newPage()
  await other.goto(url)
  await page.goto(url)
  await expect(row(page, 'Trabajo')).toBeVisible()

  // A project above the other: the page shown stays the one it was.
  await drag(page, row(page, 'Trabajo'), row(page, 'Casa'))
  await expect.poll(order).toEqual(['Trabajo: ', 'Casa: Obras, Compras'])
  expect(new URL(page.url()).pathname).toBe(url)
  await expect(nav(other).getByRole('link').filter({ hasText: /^.(Casa|Trabajo)$/ })).toHaveText([/Trabajo$/, /Casa$/])

  // Undone from the toast that says so.
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect.poll(order).toEqual(['Casa: Obras, Compras', 'Trabajo: '])

  // A board above the other in its project; the project's page shows them so.
  await drag(page, row(page, 'Compras'), row(page, 'Obras'))
  await expect.poll(order).toEqual(['Casa: Compras, Obras', 'Trabajo: '])
  expect(new URL(page.url()).pathname).toBe(url)
  await page.goto(`${url}/p/${casa}`)
  await expect(page.getByRole('main').getByRole('link', { name: /^(Compras|Obras)/ })).toHaveText([/^Compras/, /^Obras/])
})

test('a page goes into another and out of it with the keyboard, said to a screen reader, and in its history', async ({ page }) => {
  const { url, notas, plan, tree } = await setUp(page)
  await page.goto(url)
  const said = (text: string) => expect(page.getByRole('status').filter({ hasText: text })).toBeAttached()
  // An arrow only moves once the drag listens for it, a moment after it starts: pressed again
  // where it can't go further, nothing changes.
  const arrow = (key: string, text: string) =>
    expect(async () => {
      await page.keyboard.press(key)
      await said(text)
    }).toPass()

  // «Notas» into «Plan»: space, right, space.
  await row(page, 'Notas').focus()
  await page.keyboard.press('Space')
  await said('«Notas»: en el primer nivel, posición 2 de 2.')
  await arrow('ArrowRight', '«Notas»: dentro de «Plan», posición 1 de 1.')
  await page.keyboard.press('Space')
  await said('«Notas» se ha soltado.')
  await expect.poll(tree).toContain('Plan › Notas')
  // «Plan» opens to show it, first, above what it held.
  await expect(row(page, 'Notas')).toBeVisible()
  await expect(nav(page).getByRole('link').filter({ hasText: /^(Plan|Notas|Presupuesto)$/ })).toHaveText(['Plan', 'Notas', 'Presupuesto'])
  expect(new URL(page.url()).pathname).toBe(url)

  // Back out of it: space, left, space.
  await row(page, 'Notas').focus()
  await page.keyboard.press('Space')
  await said('«Notas»: dentro de «Plan», posición 1 de 2.')
  await arrow('ArrowLeft', '«Notas»: en el primer nivel')
  await page.keyboard.press('Space')
  await expect.poll(tree).toContain('— › Notas')

  // Its history says where it went; Enter still opens it.
  await row(page, 'Notas').focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`/d/${notas}$`))
  const history = (await (await page.request.get(`/api/pages/${notas}/history`)).json()) as Array<{ kind: string; after: { parentId: string | null } }>
  expect(history.filter((e) => e.kind === 'page.moved').map((e) => e.after.parentId)).toEqual([null, plan])
})

test.describe('on a phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('a finger resting on a board’s row drags it', async ({ page }) => {
    const { url, order } = await setUp(page)
    await page.goto(url)
    await page.getByRole('button', { name: 'Alternar barra lateral' }).first().click()
    const from = (await row(page, 'Compras').boundingBox())!
    const to = (await row(page, 'Obras').boundingBox())!
    await slide(page, [from.x + from.width / 2, from.y + from.height / 2], [from.x + from.width / 2, to.y + 4], 400)
    await expect.poll(order).toEqual(['Casa: Compras, Obras', 'Trabajo: '])
  })
})
