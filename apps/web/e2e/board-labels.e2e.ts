import type { Page } from '@playwright/test'
import { expect, settle, test } from './helpers'

// A board's labels, from its «⋯» menu: each with how many of its cards have it, made, renamed,
// recoloured and deleted there. Deleting one that cards have is asked first, and undone from the
// notice; another tab sees each change live.

/** A board made through the API, with three cards: two with «Urgente», one with nothing. */
async function boardWithLabels(page: Page) {
  const workspace = (await (await page.request.post('/api/workspaces', { data: { name: 'Etiquetas del tablero E2E' } })).json()) as { id: string }
  const project = (await (await page.request.post(`/api/workspaces/${workspace.id}/projects`, { data: { name: 'Casa' } })).json()) as { id: string }
  const board = (await (await page.request.post(`/api/projects/${project.id}/boards`, { data: { name: 'Obras' } })).json()) as { id: string }
  const { columns } = (await (await page.request.get(`/api/boards/${board.id}`)).json()) as { columns: Array<{ id: string }> }
  const label = (await (await page.request.post(`/api/boards/${board.id}/labels`, { data: { name: 'Urgente', color: 'amber' } })).json()) as { id: string }
  const cards: Record<string, string> = {}
  for (const [title, labelIds] of [
    ['Pintar el salón', [label.id]],
    ['Cambiar el grifo', [label.id]],
    ['Comprar bombillas', []],
  ] as const) {
    const card = (await (await page.request.post(`/api/columns/${columns[0]!.id}/cards`, { data: { title } })).json()) as { id: string }
    if (labelIds.length) expect((await page.request.patch(`/api/cards/${card.id}`, { data: { labelIds } })).status()).toBe(200)
    cards[title] = card.id
  }
  return { url: `/w/${workspace.id}/b/${board.id}`, cards }
}

test('the board’s labels are made, changed and deleted from its menu, asked first when cards have one, and seen live elsewhere', async ({ page, context, baseURL }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 860 })
  const { url } = await boardWithLabels(page)
  const other = await context.newPage()
  await settle(other, baseURL!)
  await other.goto(url)
  await expect(other.getByRole('button', { name: 'Pintar el salón' })).toBeVisible()
  // A label by its whole name: «Urgente» is not «Muy urgente».
  const chips = (name: string) => other.locator('.label-chip').filter({ has: other.getByText(name, { exact: true }) })
  await expect(chips('Urgente')).toHaveCount(2)

  await page.goto(url)
  await page.getByRole('button', { name: 'Acciones del tablero' }).click()
  await page.getByRole('menuitem', { name: 'Etiquetas…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Etiquetas del tablero' })
  const row = (name: string) => dialog.getByRole('listitem').filter({ has: page.locator('.label-chip').getByText(name, { exact: true }) })
  await expect(row('Urgente')).toContainText('2 tarjetas')

  // A new one, with its colour: it has no cards yet, and the focus goes to it.
  await dialog.getByRole('button', { name: 'Crear etiqueta' }).click()
  await dialog.getByRole('textbox', { name: 'Nombre de la etiqueta' }).fill('Revisar')
  await dialog.getByRole('radio', { name: 'Jade' }).click()
  await dialog.getByRole('button', { name: 'Guardar' }).click()
  await expect(row('Revisar')).toContainText('0 tarjetas')
  await expect(row('Revisar').locator('.label-chip')).toHaveClass(/\bc-jade\b/)
  await expect(dialog.getByRole('button', { name: 'Editar Revisar' })).toBeFocused()

  // Renamed and recoloured: the cards that have it show it so in the other tab; the notice's
  // «Deshacer» puts it back as it was.
  await dialog.getByRole('button', { name: 'Editar Urgente' }).click()
  await dialog.getByRole('textbox', { name: 'Nombre de la etiqueta' }).fill('Muy urgente')
  await dialog.getByRole('radio', { name: 'Caqui' }).click()
  await dialog.getByRole('textbox', { name: 'Nombre de la etiqueta' }).press('Enter')
  await expect(row('Muy urgente')).toContainText('2 tarjetas')
  await expect(dialog.getByRole('button', { name: 'Editar Muy urgente' })).toBeFocused()
  await expect(chips('Muy urgente')).toHaveCount(2)
  await expect(chips('Muy urgente').first()).toHaveClass(/\bc-tomato\b/)
  await dialog.screenshot({ path: testInfo.outputPath('1-etiquetas-del-tablero.png'), animations: 'disabled' })
  const toast = (text: string) => page.locator('[data-sonner-toast]', { hasText: text })
  await toast('Etiqueta «Muy urgente» cambiada').getByRole('button', { name: 'Deshacer' }).click()
  await expect(row('Urgente')).toContainText('2 tarjetas')
  await expect(row('Urgente').locator('.label-chip')).toHaveClass(/\bc-amber\b/)
  await expect(chips('Urgente')).toHaveCount(2)
  await expect(chips('Urgente').first()).toHaveClass(/\bc-amber\b/)

  // Deleting one that cards have is asked, saying how many; called off, it stays.
  await dialog.getByRole('button', { name: 'Eliminar Urgente' }).click()
  const confirm = page.getByRole('dialog', { name: '¿Eliminar la etiqueta «Urgente»?' })
  await expect(confirm).toContainText('Se quitará de las 2 tarjetas que la llevan.')
  await expect(confirm).toContainText('desde la papelera')
  await page.screenshot({ path: testInfo.outputPath('2-confirmar-eliminar.png'), animations: 'disabled' })
  await confirm.getByRole('button', { name: 'Cancelar' }).click()
  await expect(confirm).toHaveCount(0)
  await expect(row('Urgente')).toBeVisible()

  // Deleted: it goes from the cards, and the notice's «Deshacer» brings it back on them, with the
  // dialog still open.
  await dialog.getByRole('button', { name: 'Eliminar Urgente' }).click()
  await confirm.getByRole('button', { name: 'Eliminar' }).click()
  await expect(row('Urgente')).toHaveCount(0)
  await expect(chips('Urgente')).toHaveCount(0)
  await toast('Etiqueta «Urgente» movida a la papelera').getByRole('button', { name: 'Deshacer' }).click()
  await expect(row('Urgente')).toContainText('2 tarjetas')
  await expect(chips('Urgente')).toHaveCount(2)

  // One no card has goes without asking.
  await dialog.getByRole('button', { name: 'Eliminar Revisar' }).click()
  await expect(row('Revisar')).toHaveCount(0)
  await expect(page.getByText('Etiqueta «Revisar» movida a la papelera')).toBeVisible()
  await expect(page.getByRole('dialog', { name: /^¿Eliminar/ })).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: 'Crear etiqueta' })).toBeFocused()
})

test('from a card’s sheet, deleting a label asks, counting archived cards, and the list stays open behind', async ({ page }) => {
  const { url, cards } = await boardWithLabels(page)
  // An archived card has it too: it counts, and loses it as well.
  expect((await page.request.post(`/api/cards/${cards['Cambiar el grifo']}/archive`)).status()).toBeLessThan(300)
  await page.goto(url)
  await page.getByRole('button', { name: 'Comprar bombillas' }).click()
  const sheet = page.getByRole('dialog', { name: 'Comprar bombillas' })
  await sheet.getByRole('button', { name: 'Añadir etiquetas' }).click()
  await page.getByRole('button', { name: 'Editar Urgente' }).click()
  const name = page.getByRole('textbox', { name: 'Nombre de la etiqueta' })
  await name.fill('Urgente ya')
  await page.getByRole('button', { name: 'Eliminar', exact: true }).click()
  const confirm = page.getByRole('dialog', { name: '¿Eliminar la etiqueta «Urgente»?' })
  await expect(confirm).toContainText('Se quitará de las 2 tarjetas que la llevan.')
  // Called off, the form is still there, as it was left.
  await confirm.getByRole('button', { name: 'Cancelar' }).click()
  await expect(confirm).toHaveCount(0)
  await expect(name).toHaveValue('Urgente ya')
  // Deleted, the list shows again without it, and no card keeps it.
  await page.getByRole('button', { name: 'Eliminar', exact: true }).click()
  await confirm.getByRole('button', { name: 'Eliminar' }).click()
  await expect(page.getByRole('button', { name: 'Crear etiqueta' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Editar Urgente' })).toHaveCount(0)
  await expect(page.locator('.label-chip', { hasText: 'Urgente' })).toHaveCount(0)
  const archived = (await (await page.request.get(`/api/cards/${cards['Cambiar el grifo']}`)).json()) as { labels: unknown[] }
  expect(archived.labels).toEqual([])
})
