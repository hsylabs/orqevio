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
  await namesMenu.getByRole('menuitemradio', { name: 'Recuento' }).focus()
  await page.keyboard.press('Enter')
  await expect(namesMenu).toBeHidden()
  const count = editor.getByRole('button', { name: 'Cálculo de «Nombre»: Recuento 2' })
  await expect(count).toBeFocused()

  // Longer than the editor waits before it saves: nothing was, the page is the version it was.
  await page.waitForTimeout(1500)
  expect(await read()).toEqual(first)
  await expect(page.getByText('Cambios sin guardar')).toBeHidden()

  // Remembered in this browser, as the page opens again.
  await page.reload()
  await expect(average).toBeVisible()
  await expect(count).toBeVisible()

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
