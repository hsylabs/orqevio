import type { Page } from '@playwright/test'
import { expect, test } from './helpers'

// A card goes to another board of the workspace from its sheet: the board, then the column, at
// whose end it goes. The sheet follows it there, and the other board, open elsewhere, gets it live.

/** A project with two boards, made through the API; in the first, a card with a label. */
async function twoBoards(page: Page) {
  const workspace = (await (await page.request.post('/api/workspaces', { data: { name: 'Mover E2E' } })).json()) as { id: string }
  const project = (await (await page.request.post(`/api/workspaces/${workspace.id}/projects`, { data: { name: 'Oficina' } })).json()) as { id: string }
  const board = async (name: string) => {
    const made = (await (await page.request.post(`/api/projects/${project.id}/boards`, { data: { name } })).json()) as { id: string }
    const { columns } = (await (await page.request.get(`/api/boards/${made.id}`)).json()) as { columns: Array<{ id: string; name: string }> }
    return { id: made.id, columns }
  }
  const from = await board('Entrada')
  const to = await board('Archivo')
  const card = (await (await page.request.post(`/api/columns/${from.columns[0]!.id}/cards`, { data: { title: 'Factura de luz' } })).json()) as { id: string }
  const label = (await (await page.request.post(`/api/boards/${from.id}/labels`, { data: { name: 'Urgente', color: 'amber' } })).json()) as { id: string }
  expect((await page.request.patch(`/api/cards/${card.id}`, { data: { labelIds: [label.id] } })).status()).toBe(200)
  return { workspaceId: workspace.id, from, to, cardId: card.id }
}

test('a card goes to another board from its sheet, with the keyboard; the sheet follows it, and the other board gets it live', async ({ page, context }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 860 })
  const { workspaceId, from, to, cardId } = await twoBoards(page)
  // The other board, open in another tab.
  const other = await context.newPage()
  await other.goto(`/w/${workspaceId}/b/${to.id}`)
  await expect(other.getByRole('region', { name: 'Columna Hecho' })).toBeVisible()

  await page.goto(`/w/${workspaceId}/b/${from.id}?card=${cardId}`)
  const sheet = page.getByRole('dialog', { name: 'Detalle de la tarjeta' })
  await expect(sheet.getByRole('textbox', { name: 'Título de la tarjeta' })).toHaveValue('Factura de luz')
  await sheet.getByRole('button', { name: 'Por hacer', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Mover a otro tablero…' }).click()

  const dialog = page.getByRole('dialog', { name: 'Mover a otro tablero' })
  await expect(dialog).toContainText('Sus etiquetas son de este tablero')
  // Only the other boards, by project.
  await expect(dialog.getByRole('region', { name: 'Oficina' }).getByRole('button')).toHaveText(['Archivo'])
  await page.screenshot({ path: testInfo.outputPath('move-card-boards.png') })
  await dialog.getByRole('button', { name: 'Archivo' }).focus()
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('button', { name: 'Hecho' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('move-card-columns.png') })
  await dialog.getByRole('button', { name: 'Hecho' }).focus()
  await page.keyboard.press('Enter')

  // The sheet follows it to its new board, in its new column.
  await expect(page.getByText('Tarjeta movida a «Archivo»')).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/b/${to.id}\\?card=${cardId}`))
  await expect(page.getByRole('dialog', { name: 'Detalle de la tarjeta' }).getByRole('button', { name: 'Hecho', exact: true })).toBeVisible()
  const saved = (await (await page.request.get(`/api/cards/${cardId}`)).json()) as { boardId: string; columnId: string; labelIds: string[] }
  expect(saved).toMatchObject({ boardId: to.id, columnId: to.columns.find((c) => c.name === 'Hecho')!.id, labelIds: [] })

  // The other tab got it live.
  await expect(other.getByRole('region', { name: 'Columna Hecho' }).getByText('Factura de luz')).toBeVisible()
})

test('going back to the boards, or closing, moves nothing', async ({ page }) => {
  const { workspaceId, from, cardId } = await twoBoards(page)
  await page.goto(`/w/${workspaceId}/b/${from.id}?card=${cardId}`)
  const sheet = page.getByRole('dialog', { name: 'Detalle de la tarjeta' })
  await sheet.getByRole('button', { name: 'Por hacer', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Mover a otro tablero…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Mover a otro tablero' })
  await dialog.getByRole('button', { name: 'Archivo' }).click()
  await dialog.getByRole('button', { name: 'Otro tablero' }).click()
  await expect(dialog.getByRole('button', { name: 'Archivo' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  // Opened again, it starts from the boards.
  await sheet.getByRole('button', { name: 'Por hacer', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Mover a otro tablero…' }).click()
  await expect(dialog.getByRole('button', { name: 'Archivo' })).toBeVisible()
  await page.keyboard.press('Escape')
  expect(((await (await page.request.get(`/api/cards/${cardId}`)).json()) as { boardId: string }).boardId).toBe(from.id)
})
