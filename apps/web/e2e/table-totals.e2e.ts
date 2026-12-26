import type { Page } from '@playwright/test'
import { expect, test } from './helpers'

// A register kept as a table, as «Horas Extras» was in Notion: its hours add up under their column,
// and another calculation can be chosen for it. The totals are the editor's own: the page saves the
// table alone, the same one agents and GitHub read.
const HOURS = ['| Nombre | Fecha | Horas | Texto |', '| --- | --- | --- | --- |', '| Ana | 2026-12-01 | 2 | Cierre |', '| Ana | 2026-12-03 | 1 | |'].join('\n')

async function openPage(page: Page, name: string, content: string) {
  const workspace = (await (await page.request.post('/api/workspaces', { data: { name } })).json()) as { id: string }
  const project = (await (await page.request.post(`/api/workspaces/${workspace.id}/projects`, { data: { name: 'Registros' } })).json()) as { id: string }
  const created = await page.request.post(`/api/projects/${project.id}/pages`, { data: { title: 'Horas Extras', content } })
  expect(created.status(), await created.text()).toBe(201)
  const pageId = ((await created.json()) as { id: string }).id
  await page.goto(`/w/${workspace.id}/d/${pageId}`)
  const editor = page.getByRole('textbox', { name: 'Contenido de la página' })
  await expect(editor.locator('table')).toBeVisible()
  const read = async () => (await (await page.request.get(`/api/pages/${pageId}`)).json()) as { content: string; version: number }
  return { editor, read }
}

test('the focus comes back to its button from a menu opened right after another closed', async ({ page }) => {
  // Timers with no delay, like the one that gives the focus back as a menu closes, held for a
  // while as on a busy machine: the first menu's runs with the second one open.
  await page.addInitScript(() => {
    const timer = window.setTimeout.bind(window)
    window.setTimeout = ((callback: TimerHandler, after?: number, ...rest: unknown[]) => timer(callback, after || 500, ...rest)) as typeof window.setTimeout
  })
  const { editor } = await openPage(page, 'Totales foco E2E', HOURS)
  await editor.getByRole('button', { name: 'Cálculo de «Horas»: Suma 3' }).click()
  await page.getByRole('menu', { name: 'Cálculo de «Horas»' }).getByRole('menuitemradio', { name: 'Media' }).click()
  await editor.getByRole('button', { name: 'Cálculo de «Nombre»: Calcular' }).focus()
  await page.keyboard.press('Enter')
  const menu = page.getByRole('menu', { name: 'Cálculo de «Nombre»' })
  await expect(menu.getByRole('menuitemradio', { name: 'Sin cálculo' })).toBeFocused()
  // Longer than the first menu's timer is held.
  await page.waitForTimeout(800)
  await page.keyboard.press('ArrowUp')
  await expect(menu.getByRole('menuitemradio', { name: 'Recuento' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(editor.getByRole('button', { name: 'Cálculo de «Nombre»: Recuento 2' })).toBeFocused()
})

test('the hours of a register add up under their column, with the calculation chosen; the page saves the table alone', async ({ page }) => {
  const content = `Horas del mes\n\n${HOURS}\n\nFin`
  const { editor, read } = await openPage(page, 'Totales E2E', content)
  const first = await read()

  // The sum of the numbers, under them; the other columns offer a calculation.
  const hours = editor.getByRole('button', { name: 'Cálculo de «Horas»: Suma 3' })
  await expect(hours).toBeVisible()
  await expect(hours).toHaveText(/^Suma\s*3$/)
  await expect(editor.getByRole('button', { name: 'Cálculo de «Nombre»: Calcular' })).toBeAttached()

  // An average, chosen from its menu.
  await hours.click()
  const menu = page.getByRole('menu', { name: 'Cálculo de «Horas»' })
  await expect(menu.getByRole('menuitemradio', { name: 'Suma' })).toHaveAttribute('aria-checked', 'true')
  await menu.getByRole('menuitemradio', { name: 'Media' }).click()
  await expect(menu).toBeHidden()
  const average = editor.getByRole('button', { name: 'Cálculo de «Horas»: Media 1,5' })
  await expect(average).toBeVisible()

  // From the keyboard, a count of the names: the focus comes back to the button.
  const names = editor.getByRole('button', { name: 'Cálculo de «Nombre»: Calcular' })
  await names.focus()
  await page.keyboard.press('Enter')
  const namesMenu = page.getByRole('menu', { name: 'Cálculo de «Nombre»' })
  await expect(namesMenu.getByRole('menuitemradio')).toHaveText(['Recuento', 'Sin cálculo'])
  // The calculation it shows has the focus, as in a list of options.
  await expect(namesMenu.getByRole('menuitemradio', { name: 'Sin cálculo' })).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(namesMenu.getByRole('menuitemradio', { name: 'Recuento' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(namesMenu).toBeHidden()
  const count = editor.getByRole('button', { name: 'Cálculo de «Nombre»: Recuento 2' })
  await expect(count).toBeFocused()

  // The arrows go along the row; a key there never edits the page.
  await page.keyboard.press('ArrowRight')
  await expect(editor.getByRole('button', { name: 'Cálculo de «Fecha»: Calcular' })).toBeFocused()
  await page.keyboard.press('Backspace')
  await page.keyboard.press('x')
  await page.keyboard.press('ArrowLeft')
  await expect(count).toBeFocused()

  // Longer than the editor waits before it saves: nothing was, the page is the version it was.
  await page.waitForTimeout(1500)
  expect(await read()).toEqual(first)
  await expect(page.getByText('Cambios sin guardar')).toBeHidden()

  // Remembered in this browser, as the page opens again.
  await page.reload()
  await expect(average).toBeVisible()
  await expect(count).toBeVisible()

  // The pointer crosses the totals to the «+» under the table: it stays, and adds a row.
  const last = editor.locator('tbody td').filter({ hasText: /^1$/ })
  await last.hover()
  const add = page.getByRole('button', { name: 'Añadir una fila' })
  await expect(add).toBeVisible()
  const from = (await last.boundingBox())!
  const to = (await add.boundingBox())!
  await page.mouse.move(to.x + to.width / 2, from.y + from.height / 2)
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 })
  await expect(add).toBeVisible()
  await add.click()
  await expect(editor.locator('tbody tr')).toHaveCount(4)
  // The editor takes the focus with the next frame: keys reach it from then on.
  await expect(editor).toBeFocused()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(editor.locator('tbody tr')).toHaveCount(3)

  // The figure follows what is typed; what is saved is the table.
  await editor.locator('tbody td').filter({ hasText: /^1$/ }).click()
  await page.keyboard.press('End')
  await page.keyboard.type(',5')
  await expect(editor.getByRole('button', { name: 'Cálculo de «Horas»: Media 1,75' })).toBeVisible()
  await expect.poll(async () => (await read()).content).toContain('| 1,5 ')
  const saved = (await read()).content
  expect(saved).not.toMatch(/Media|Recuento|Suma/)
  expect(saved).toMatch(/^Horas del mes\n\n\| Nombre +\| Fecha +\| Horas +\| Texto +\|\n/)
})
