import { expect, test } from './helpers'

// A register looked at without changing it: sorted, filtered, added up by month and on a calendar.
const HOURS = [
  '| Nombre | Fecha | Horas |',
  '| --- | --- | --- |',
  '| Ana | 3 de diciembre de 2026 | 1,5 h |',
  '| Luis | 12/11/2026 | 4 h |',
  '| Eva | 2026-12-01 | 2 h |',
  '| Sin día | pendiente | 8 h |',
  '| Ana | 20 de noviembre de 2026 | 3 h |',
].join('\n')

test('a table is sorted, filtered, added up by month and laid on a calendar, and the page stays as it was', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00'))
  const workspace = (await (await page.request.post('/api/workspaces', { data: { name: 'Vista E2E' } })).json()) as { id: string }
  const project = (await (await page.request.post(`/api/workspaces/${workspace.id}/projects`, { data: { name: 'Registros' } })).json()) as { id: string }
  const created = await page.request.post(`/api/projects/${project.id}/pages`, { data: { title: 'Horas', content: `${HOURS}\n\nFin` } })
  expect(created.status(), await created.text()).toBe(201)
  const pageId = ((await created.json()) as { id: string }).id
  await page.goto(`/w/${workspace.id}/d/${pageId}`)
  const editor = page.getByRole('textbox', { name: 'Contenido de la página' })
  await expect(editor.locator('table')).toBeVisible()
  const read = async () => (await (await page.request.get(`/api/pages/${pageId}`)).json()) as { content: string; version: number }
  const first = await read()

  // A count chosen under the table for the names: the view shows it too.
  await editor.getByRole('button', { name: 'Cálculo de «Nombre»: Calcular' }).click()
  await page.getByRole('menuitemradio', { name: 'Recuento' }).click()

  // From the table's menu.
  await editor.getByRole('cell', { name: 'Eva' }).click()
  await page.getByRole('button', { name: 'Opciones de la tabla' }).click()
  await page.getByRole('menuitem', { name: 'Ver, ordenar y filtrar' }).click()
  const dialog = page.getByRole('dialog', { name: 'Ver la tabla' })
  await expect(dialog).toBeVisible()
  // The focus is in the dialog, not back in the page.
  await expect(dialog.locator(':focus')).toHaveCount(1)
  const names = dialog.locator('tbody tr td:first-child')
  await expect(names).toHaveText(['Ana', 'Luis', 'Eva', 'Sin día', 'Ana'])
  await expect(dialog.locator('tfoot')).toContainText('18,5 h')
  await expect(dialog.locator('tfoot')).toContainText('Recuento 5')

  // Sorted by date, both ways and back to the table's order; a date that isn't one goes last.
  const byDate = dialog.getByRole('button', { name: 'Fecha' })
  await byDate.click()
  await expect(names).toHaveText(['Luis', 'Ana', 'Eva', 'Ana', 'Sin día'])
  await byDate.click()
  await expect(names).toHaveText(['Ana', 'Eva', 'Ana', 'Luis', 'Sin día'])
  await byDate.click()
  await expect(names).toHaveText(['Ana', 'Luis', 'Eva', 'Sin día', 'Ana'])

  // Filtered by words and by month; the total is of the rows shown.
  await dialog.getByRole('searchbox').fill('ana')
  await expect(names).toHaveText(['Ana', 'Ana'])
  await expect(dialog.locator('tfoot')).toContainText('4,5 h')
  await expect(dialog.getByRole('status')).toHaveText('2 de 5 filas')
  await dialog.getByRole('searchbox').fill('')
  await dialog.getByRole('combobox', { name: 'Mes' }).selectOption({ label: 'Noviembre de 2026' })
  await expect(names).toHaveText(['Luis', 'Ana'])
  await expect(dialog.locator('tfoot')).toContainText('7 h')
  await dialog.getByRole('combobox', { name: 'Mes' }).selectOption({ label: 'Todos los meses' })

  // By month.
  await dialog.getByRole('radio', { name: 'Por mes' }).click()
  await expect(dialog.locator('tbody tr')).toHaveText([/Noviembre de 2026\s*2\s*2\s*7 h/, /Diciembre de 2026\s*2\s*2\s*3,5 h/, /Sin fecha\s*1\s*1\s*8 h/])
  await dialog.getByRole('button', { name: 'Diciembre de 2026' }).click()
  await expect(names).toHaveText(['Ana', 'Eva'])

  // On a calendar: this month, a day's rows, and the month before.
  await dialog.getByRole('radio', { name: 'Calendario' }).click()
  await expect(dialog.getByRole('heading', { name: 'Diciembre de 2026' })).toBeVisible()
  await dialog.getByRole('button', { name: '3 de diciembre: 1 fila' }).click()
  await expect(dialog.getByRole('list', { name: '3 de diciembre' })).toHaveText('Nombre: Ana · Horas: 1,5 h')
  await dialog.getByRole('button', { name: 'Mes anterior' }).click()
  await expect(dialog.getByRole('button', { name: '12 de noviembre: 1 fila' })).toBeVisible()

  // Closed, the page is the version it was.
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  // The focus goes back to the table or to its menu, not to the page itself.
  await expect.poll(() => page.evaluate(() => document.activeElement === document.body)).toBe(false)
  await page.waitForTimeout(1500)
  expect(await read()).toEqual(first)

  // On a phone it fits: names give way to how many.
  await page.setViewportSize({ width: 390, height: 780 })
  await editor.getByRole('cell', { name: 'Eva' }).click()
  await page.getByRole('button', { name: 'Opciones de la tabla' }).click()
  await page.getByRole('menuitem', { name: 'Ver, ordenar y filtrar' }).click()
  await dialog.getByRole('radio', { name: 'Calendario' }).click()
  await expect(dialog.getByRole('button', { name: '3 de diciembre: 1 fila' })).toBeVisible()
  const box = (await dialog.boundingBox())!
  expect(box.width).toBeLessThanOrEqual(390)
})
