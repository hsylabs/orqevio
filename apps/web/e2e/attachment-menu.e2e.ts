import type { Locator, Page } from '@playwright/test'
import { expect, test } from './helpers'

// Each file of a card or a page has a «⋯»: rename it, with its history, or move it to another card
// or page found by searching. Its link stays the same, so a text that links it still works.

/** How much it shows: 0 hidden, 1 seen. */
const opacity = (element: Locator) => element.evaluate((e) => getComputedStyle(e).opacity)

/** A board with a card and a page in one project, the card with a file, made through the API. */
async function setUp(page: Page) {
  const workspace = (await (await page.request.post('/api/workspaces', { data: { name: 'Archivos E2E' } })).json()) as { id: string }
  const project = (await (await page.request.post(`/api/workspaces/${workspace.id}/projects`, { data: { name: 'Casa' } })).json()) as { id: string }
  const board = (await (await page.request.post(`/api/projects/${project.id}/boards`, { data: { name: 'Gastos' } })).json()) as { id: string }
  const { columns } = (await (await page.request.get(`/api/boards/${board.id}`)).json()) as { columns: Array<{ id: string }> }
  const card = (await (await page.request.post(`/api/columns/${columns[0]!.id}/cards`, { data: { title: 'Luz de marzo' } })).json()) as { id: string }
  const doc = (await (await page.request.post(`/api/projects/${project.id}/pages`, { data: { title: 'Facturas de marzo' } })).json()) as { id: string }
  const uploaded = await page.request.post(`/api/cards/${card.id}/attachments`, { headers: { 'Content-Type': 'text/plain', 'X-File-Name': 'scan001.txt' }, data: Buffer.from('Factura') })
  const file = (await uploaded.json()) as { id: string; url: string }
  // The description links it.
  await page.request.patch(`/api/cards/${card.id}`, { data: { description: `Aquí está [la factura](${file.url}).` } })
  return { workspaceId: workspace.id, boardId: board.id, cardId: card.id, pageId: doc.id, file }
}

test('a card’s file renamed from its «⋯», said in the history, then moved to a page found by searching', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const { workspaceId, boardId, cardId, pageId, file } = await setUp(page)
  await page.goto(`/w/${workspaceId}/b/${boardId}?card=${cardId}`)
  const sheet = page.getByRole('dialog', { name: 'Luz de marzo' })
  const menu = sheet.getByRole('button', { name: 'Acciones de scan001.txt' })

  // Shown when its row is pointed at.
  await expect.poll(() => opacity(menu)).toBe('0')
  await sheet.getByRole('link', { name: 'scan001.txt', exact: true }).hover()
  await expect.poll(() => opacity(menu)).toBe('1')
  await menu.click()
  await page.screenshot({ path: testInfo.outputPath('attachment-menu.png') })
  await page.getByRole('menuitem', { name: 'Renombrar' }).click()

  // The name without its extension is selected first: writing replaces just that.
  const prompt = page.getByRole('dialog', { name: 'Renombrar archivo' })
  await expect(prompt.getByLabel('Nombre del archivo')).toBeFocused()
  await page.keyboard.type('luz-marzo')
  await expect(prompt.getByLabel('Nombre del archivo')).toHaveValue('luz-marzo.txt')
  await page.keyboard.press('Enter')
  // Its address says its new name: what the browser kept from before isn't used.
  await expect(sheet.getByRole('link', { name: 'luz-marzo.txt', exact: true })).toHaveAttribute('href', `${file.url}?name=luz-marzo.txt`)
  // The link in the description still opens it.
  await expect(sheet.getByRole('textbox', { name: 'Descripción de la tarjeta' }).getByRole('link', { name: 'la factura' })).toHaveAttribute('href', file.url)

  await sheet.getByRole('button', { name: 'Acciones de la tarjeta' }).click()
  await page.getByRole('menuitem', { name: 'Historial' }).click()
  const history = page.getByRole('dialog', { name: /^Historial de/ })
  await expect(history.getByRole('listitem').filter({ hasText: 'cambió el nombre del archivo «scan001.txt» a «luz-marzo.txt»' })).toBeVisible()
  await page.keyboard.press('Escape')

  // To a page, found by searching; the cards and the pages found, apart.
  await sheet.getByRole('link', { name: 'luz-marzo.txt', exact: true }).hover()
  await sheet.getByRole('button', { name: 'Acciones de luz-marzo.txt' }).click()
  await page.getByRole('menuitem', { name: 'Mover a…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Mover archivo' })
  await expect(dialog.getByText('Escribe para buscar')).toBeVisible()
  // What is typed goes to its search.
  await expect(dialog.getByLabel('Buscar una tarjeta o un documento')).toBeFocused()
  await page.keyboard.type('Facturas')
  await expect(dialog.getByRole('region', { name: 'Documentos' }).getByRole('button')).toHaveText([/Facturas de marzo\s*Casa/])
  await page.screenshot({ path: testInfo.outputPath('attachment-move.png') })
  await dialog.getByRole('region', { name: 'Documentos' }).getByRole('button', { name: /Facturas de marzo/ }).click()
  await expect(page.getByText('«luz-marzo.txt» se movió a «Facturas de marzo»')).toBeVisible()
  await expect(dialog).toBeHidden()
  await expect(sheet.getByRole('link', { name: 'luz-marzo.txt', exact: true })).toHaveCount(0)
  const saved = (await (await page.request.get(`/api/pages/${pageId}`)).json()) as { attachments: Array<{ id: string; filename: string }> }
  expect(saved.attachments).toEqual([expect.objectContaining({ id: file.id, filename: 'luz-marzo.txt' })])
  // Its link still opens it.
  expect(await (await page.request.get(file.url)).text()).toBe('Factura')
})

test('a page’s file moves to a card; the page it is on is not offered', async ({ page }) => {
  const { workspaceId, cardId, pageId, file } = await setUp(page)
  expect((await page.request.post(`/api/attachments/${file.id}/move`, { data: { pageId } })).status()).toBe(200)
  await page.goto(`/w/${workspaceId}/d/${pageId}`)
  const footer = page.getByRole('main').locator('footer')
  await footer.getByRole('link', { name: 'scan001.txt', exact: true }).hover()
  await footer.getByRole('button', { name: 'Acciones de scan001.txt' }).click()
  await page.getByRole('menuitem', { name: 'Mover a…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Mover archivo' })
  await dialog.getByLabel('Buscar una tarjeta o un documento').fill('marzo')
  // The page it is on isn't offered; the card is, with where it is.
  await expect(dialog.getByRole('region', { name: 'Tarjetas' }).getByRole('button')).toHaveText([/Luz de marzo\s*Casa › Gastos › Por hacer/])
  await expect(dialog.getByRole('region', { name: 'Documentos' })).toHaveCount(0)
  await dialog.getByRole('button', { name: /Luz de marzo/ }).focus()
  await page.keyboard.press('Enter')
  await expect(footer.getByRole('link', { name: 'scan001.txt', exact: true })).toHaveCount(0)
  expect(((await (await page.request.get(`/api/cards/${cardId}`)).json()) as { attachmentList: Array<{ id: string }> }).attachmentList.map((a) => a.id)).toEqual([file.id])
})

test.describe('on a phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('a file’s «⋯» shows without pointing at it, and opens with a tap', async ({ page }) => {
    const { workspaceId, boardId, cardId } = await setUp(page)
    await page.goto(`/w/${workspaceId}/b/${boardId}?card=${cardId}`)
    const menu = page.getByRole('dialog', { name: 'Luz de marzo' }).getByRole('button', { name: 'Acciones de scan001.txt' })
    await menu.scrollIntoViewIfNeeded()
    expect(await opacity(menu)).toBe('1')
    await menu.tap()
    await expect(page.getByRole('menuitem', { name: 'Mover a…' })).toBeVisible()
  })
})
