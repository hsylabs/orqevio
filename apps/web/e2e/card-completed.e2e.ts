import { expect, settle, test } from './helpers'

// A card ticked off, as on Trello: with the ring beside its title on the board, or from its sheet.
// It stays in its column with a green tick and a grey title, and is no longer late. The board's
// filter can hide it, its history says so, and another tab sees it at once.
test('a card is ticked off on the board or in its sheet, stays where it is, and can be hidden', async ({ page, context, baseURL }) => {
  await page.setViewportSize({ width: 1280, height: 860 })
  const workspace = (await (await page.request.post('/api/workspaces', { data: { name: 'Completadas E2E' } })).json()) as { id: string }
  const project = (await (await page.request.post(`/api/workspaces/${workspace.id}/projects`, { data: { name: 'Casa' } })).json()) as { id: string }
  const board = (await (await page.request.post(`/api/projects/${project.id}/boards`, { data: { name: 'Obras' } })).json()) as { id: string }
  const { columns } = (await (await page.request.get(`/api/boards/${board.id}`)).json()) as { columns: Array<{ id: string }> }
  const yesterday = new Date(Date.now() - 86_400_000).toISOString()
  const late = (await (await page.request.post(`/api/columns/${columns[0]!.id}/cards`, { data: { title: 'Enviar el presupuesto', dueAt: yesterday } })).json()) as { id: string }
  await page.request.post(`/api/columns/${columns[0]!.id}/cards`, { data: { title: 'Llamar al fontanero' } })
  const url = `/w/${workspace.id}/b/${board.id}`
  const other = await context.newPage()
  await settle(other, baseURL!)
  await other.goto(url)
  await page.goto(url)

  // On the board: the ring shows on hovering the card, and ticks it off where it is.
  const card = page.getByRole('button', { name: 'Enviar el presupuesto' })
  const ticked = (where = page, title = 'Enviar el presupuesto') => where.getByRole('checkbox', { name: `Completada: ${title}` })
  await expect(ticked()).not.toBeChecked()
  await expect(ticked(other)).not.toBeChecked()
  await expect(card.locator('.text-danger')).toHaveCount(1)
  await card.hover()
  await card.locator('.card-tick').click()
  await expect(ticked()).toBeChecked()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(card).toHaveAccessibleDescription(/Completada/)
  await expect(card.locator('p')).toHaveClass(/text-ink-3/)
  // Ticked off, it is not late any more.
  await expect(card.locator('.text-danger')).toHaveCount(0)
  await expect.poll(async () => ((await (await page.request.get(`/api/cards/${late.id}`)).json()) as { completed: boolean; columnId: string })).toMatchObject({ completed: true, columnId: columns[0]!.id })
  await expect(ticked(other)).toBeChecked()

  // The filter hides the cards ticked off, and shows them again.
  await page.getByRole('button', { name: 'Filtrar' }).click()
  const hide = page.getByRole('switch', { name: 'Ocultar completadas' })
  await hide.click()
  await expect(hide).toBeChecked()
  await expect(card).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Llamar al fontanero' })).toBeVisible()
  // The rest can still be moved.
  await expect(page.getByRole('button', { name: 'Llamar al fontanero' })).not.toHaveAttribute('aria-disabled', 'true')
  await hide.click()
  await expect(card).toBeVisible()
  await page.keyboard.press('Escape')

  // In the sheet: ticked off there, the board shows it too.
  await page.getByRole('button', { name: 'Llamar al fontanero' }).click()
  const inSheet = page.getByRole('dialog').getByRole('checkbox', { name: 'Completada', exact: true })
  await expect(inSheet).not.toBeChecked()
  await inSheet.click()
  await expect(inSheet).toBeChecked()
  await page.getByRole('button', { name: 'Acciones de la tarjeta' }).click()
  await page.getByRole('menuitem', { name: 'Historial' }).click()
  const history = page.getByRole('dialog', { name: 'Historial de «Llamar al fontanero»' })
  await expect(history.getByRole('listitem').first()).toContainText('Lucía Martín la marcó como completada')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(ticked(page, 'Llamar al fontanero')).toBeChecked()
  await expect(ticked(other, 'Llamar al fontanero')).toBeChecked()

  // Unticked on the board, the first card is late again.
  await card.hover()
  await card.locator('.card-tick').click()
  await expect(ticked()).not.toBeChecked()
  await expect(card.locator('.text-danger')).toHaveCount(1)
  await expect(ticked(other)).not.toBeChecked()

  // A page that links to it, open in the other tab, follows: late, then not once it is ticked off.
  const notes = (await (await page.request.post(`/api/projects/${project.id}/pages`, { data: { title: 'Notas de obra', content: `Ver [Enviar el presupuesto](/card/${late.id})` } })).json()) as { id: string }
  await other.goto(`/w/${workspace.id}/d/${notes.id}`)
  const linked = other.getByRole('link', { name: /Enviar el presupuesto/ }).filter({ has: other.locator('.text-danger') })
  await expect(linked).toHaveCount(1)
  await card.hover()
  await card.locator('.card-tick').click()
  await expect(ticked()).toBeChecked()
  await expect(linked).toHaveCount(0)
  await expect(other.getByRole('link', { name: /Enviar el presupuesto/ }).first()).toBeVisible()
})
