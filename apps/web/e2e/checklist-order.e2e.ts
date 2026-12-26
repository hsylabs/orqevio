import type { Locator, Page } from '@playwright/test'
import { expect, settle, slide, test } from './helpers'

// A checklist's items are put in order by dragging them by their handle, and the checklists of a
// card too: with a mouse, a finger or the keyboard. The order is saved, said in the card's history,
// where it can be undone, and seen at once in another tab.

/** How much it shows: 0 hidden, 1 seen. */
const opacity = (element: Locator) => element.evaluate((e) => getComputedStyle(e).opacity)

/** A card with two checklists, «Antes» with three items and «Después» with one, made through the API. */
async function setUp(page: Page) {
  const workspace = (await (await page.request.post('/api/workspaces', { data: { name: 'Orden E2E' } })).json()) as { id: string }
  const project = (await (await page.request.post(`/api/workspaces/${workspace.id}/projects`, { data: { name: 'Casa' } })).json()) as { id: string }
  const board = (await (await page.request.post(`/api/projects/${project.id}/boards`, { data: { name: 'Mudanza' } })).json()) as { id: string }
  const { columns } = (await (await page.request.get(`/api/boards/${board.id}`)).json()) as { columns: Array<{ id: string }> }
  const card = (await (await page.request.post(`/api/columns/${columns[0]!.id}/cards`, { data: { title: 'Embalar' } })).json()) as { id: string }
  const list = async (title: string, items: string[]) => {
    const made = (await (await page.request.post(`/api/cards/${card.id}/checklists`, { data: { title } })).json()) as { id: string }
    for (const text of items) await page.request.post(`/api/checklists/${made.id}/items`, { data: { text } })
  }
  await list('Antes', ['Cajas', 'Cinta', 'Mantas'])
  await list('Después', ['Llaves'])
  const order = async () =>
    ((await (await page.request.get(`/api/cards/${card.id}`)).json()) as { checklists: Array<{ title: string; items: Array<{ text: string }> }> }).checklists.map(
      (l) => `${l.title}: ${l.items.map((i) => i.text).join(', ')}`,
    )
  return { url: `/w/${workspace.id}/b/${board.id}?card=${card.id}`, cardId: card.id, order }
}

test('items and checklists put in order with the mouse and the keyboard, said in the history and undone', async ({ page, context, baseURL }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const { url, order } = await setUp(page)
  const other = await context.newPage()
  await settle(other, baseURL!)
  await other.goto(url)
  await page.goto(url)
  const sheet = page.getByRole('dialog', { name: 'Embalar' })
  const antes = sheet.getByRole('region', { name: 'Antes' })
  const items = antes.getByRole('listitem')
  await expect(items).toHaveText(['Cajas', 'Cinta', 'Mantas'])

  // With the mouse, by its handle, seen when the item is pointed at. In the middle of the sheet,
  // clear of its header and of its edges, near which the sheet scrolls by itself.
  await antes.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  const handle = sheet.getByRole('button', { name: 'Mover «Mantas»' })
  await expect.poll(() => opacity(handle)).toBe('0')
  // The pointer moved there, not hover(): that scrolls the item to the top of the sheet, by its
  // edge, where the sheet scrolls by itself while dragging.
  const mantas = (await items.filter({ hasText: 'Mantas' }).boundingBox())!
  await page.mouse.move(mantas.x + mantas.width / 2, mantas.y + mantas.height / 2)
  await expect.poll(() => opacity(handle)).toBe('1')
  const from = (await handle.boundingBox())!
  const to = (await items.filter({ hasText: 'Cajas' }).boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  for (let step = 1; step <= 10; step++) await page.mouse.move(from.x + from.width / 2, from.y + ((to.y + 4 - from.y) * step) / 10)
  // The item follows the pointer, over the place it would go.
  await expect.poll(async () => Math.abs((await items.filter({ hasText: 'Mantas' }).boundingBox())!.y - to.y)).toBeLessThan(20)
  await page.screenshot({ path: testInfo.outputPath('checklist-drag.png') })
  await page.mouse.up()
  await expect(items).toHaveText(['Mantas', 'Cajas', 'Cinta'])
  await expect.poll(order).toEqual(['Antes: Mantas, Cajas, Cinta', 'Después: Llaves'])
  // The other tab has it at once.
  await expect(other.getByRole('dialog', { name: 'Embalar' }).getByRole('region', { name: 'Antes' }).getByRole('listitem')).toHaveText(['Mantas', 'Cajas', 'Cinta'])

  // With the keyboard: space, the arrows, space again; a screen reader hears where it is, in the
  // sheet (outside it, the open sheet hides what is said there). Each key waits for what the one
  // before said, as a person hears it; an arrow, until the drag listens for it, a moment after it
  // starts (pressed again at the end of a list, it stays there).
  const said = (text: string, timeout?: number) => expect(sheet.getByRole('status').filter({ hasText: text })).toBeAttached({ timeout })
  const arrow = (key: 'ArrowUp' | 'ArrowDown', text: string) =>
    expect(async () => {
      await page.keyboard.press(key)
      await said(text, 500)
    }).toPass()
  await sheet.getByRole('button', { name: 'Mover «Cajas»' }).focus()
  await page.keyboard.press('Space')
  await said('El punto «Cajas»: posición 2 de 3.')
  await arrow('ArrowDown', 'El punto «Cajas»: posición 3 de 3.')
  await page.keyboard.press('Space')
  await said('El punto «Cajas» se ha soltado. Posición 3 de 3.')
  await expect.poll(order).toEqual(['Antes: Mantas, Cinta, Cajas', 'Después: Llaves'])
  await expect(items).toHaveText(['Mantas', 'Cinta', 'Cajas'])

  // Escape while dragging cancels the move, and the sheet stays open.
  await sheet.getByRole('button', { name: 'Mover «Cinta»' }).focus()
  await page.keyboard.press('Space')
  await said('El punto «Cinta»: posición 2 de 3.')
  await arrow('ArrowUp', 'El punto «Cinta»: posición 1 de 3.')
  await page.keyboard.press('Escape')
  await said('Movimiento del punto «Cinta» cancelado.')
  await expect(sheet).toBeVisible()
  await expect(items).toHaveText(['Mantas', 'Cinta', 'Cajas'])

  // A checklist, before the other.
  await sheet.getByRole('button', { name: 'Mover la checklist «Después»' }).focus()
  await page.keyboard.press('Space')
  await said('La checklist «Después»: posición 2 de 2.')
  await arrow('ArrowUp', 'La checklist «Después»: posición 1 de 2.')
  await page.keyboard.press('Space')
  await expect.poll(order).toEqual(['Después: Llaves', 'Antes: Mantas, Cinta, Cajas'])
  await expect(sheet.getByRole('region', { name: /^(Antes|Después)$/ })).toHaveText([/^Después/, /^Antes/])

  // The history says so, and undoes it.
  await sheet.getByRole('button', { name: 'Acciones de la tarjeta' }).click()
  await page.getByRole('menuitem', { name: 'Historial' }).click()
  const history = page.getByRole('dialog', { name: /^Historial de/ })
  await expect(history.getByRole('listitem').filter({ hasText: 'movió la checklist «Después» del puesto 2 al 1' })).toBeVisible()
  const first = history.getByRole('listitem').filter({ hasText: 'movió el punto «Mantas» del puesto 3 al 1' })
  await expect(first).toBeVisible()
  await first.getByRole('button', { name: 'Deshacer', exact: true }).click()
  await expect.poll(order).toEqual(['Después: Llaves', 'Antes: Cinta, Cajas, Mantas'])
})

test('a move stays on screen when a reading of the card asked before it answers late', async ({ page }) => {
  const { url, cardId, order } = await setUp(page)
  await page.goto(url)
  const sheet = page.getByRole('dialog', { name: 'Embalar' })
  const items = sheet.getByRole('region', { name: 'Antes' }).getByRole('listitem')
  await expect(items).toHaveText(['Cajas', 'Cinta', 'Mantas'])
  // From here on the card's readings bring what there was when asked, once released; and the move
  // is saved only after that.
  let release = () => {}
  let save = () => {}
  const released = new Promise<void>((resolve) => (release = resolve))
  const saved = new Promise<void>((resolve) => (save = resolve))
  let moved = false
  let held = 0
  await page.route(`**/api/cards/${cardId}`, async (route) => {
    // Asked after the move and before it is saved (a live update arriving late, say), a reading
    // brings the order the server still holds: it is answered once the move is saved.
    if (moved) {
      await saved
      return route.continue().catch(() => {})
    }
    const response = await route.fetch()
    held++
    await released
    // The app may have called it off meanwhile.
    await route.fulfill({ response }).catch(() => {})
  })
  await page.route('**/api/checklist-items/*', async (route) => {
    await saved
    await route.continue()
  })
  // A comment written elsewhere: the card is read again.
  await page.request.post(`/api/cards/${cardId}/comments`, { data: { body: 'Falta celo' } })
  await expect.poll(() => held).toBeGreaterThan(0)

  const said = (text: string, timeout?: number) => expect(sheet.getByRole('status').filter({ hasText: text })).toBeAttached({ timeout })
  await sheet.getByRole('button', { name: 'Mover «Mantas»' }).focus()
  await page.keyboard.press('Space')
  await said('El punto «Mantas»: posición 3 de 3.')
  for (const position of [2, 1])
    await expect(async () => {
      await page.keyboard.press('ArrowUp')
      await said(`El punto «Mantas»: posición ${position} de 3.`, 500)
    }).toPass()
  moved = true
  await page.keyboard.press('Space')
  await expect(items).toHaveText(['Mantas', 'Cajas', 'Cinta'])
  release()
  // Long enough for a late answer to be drawn.
  await page.waitForTimeout(500)
  await expect(items).toHaveText(['Mantas', 'Cajas', 'Cinta'])
  save()
  await expect.poll(order).toEqual(['Antes: Mantas, Cajas, Cinta', 'Después: Llaves'])
  // A request still on its way through here would otherwise fail the next test. It isn't waited
  // for: one the app called off may never be answered (Firefox).
  await page.unrouteAll({ behavior: 'ignoreErrors' })
})

test.describe('on a phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('the handles show without pointing at them, in the room left of the items; a finger resting on one drags it', async ({ page }) => {
    const { url, order } = await setUp(page)
    await page.goto(url)
    const sheet = page.getByRole('dialog', { name: 'Embalar' })
    const handle = sheet.getByRole('button', { name: 'Mover «Cajas»' })
    await handle.scrollIntoViewIfNeeded()
    expect(await opacity(handle)).toBe('1')
    // On the screen, and left of its item's box.
    const box = (await handle.boundingBox())!
    const checkbox = (await sheet.getByRole('checkbox', { name: 'Cajas' }).boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(checkbox.x)

    // A finger resting a moment on «Mantas»'s handle, then sliding over «Cajas».
    const items = sheet.getByRole('region', { name: 'Antes' }).getByRole('listitem')
    await items.first().evaluate((e) => e.scrollIntoView({ block: 'center' }))
    const from = (await sheet.getByRole('button', { name: 'Mover «Mantas»' }).boundingBox())!
    const to = (await items.filter({ hasText: 'Cajas' }).boundingBox())!
    await slide(page, [from.x + from.width / 2, from.y + from.height / 2], [from.x + from.width / 2, to.y + 4], 400)
    await expect.poll(order).toEqual(['Antes: Mantas, Cajas, Cinta', 'Después: Llaves'])
  })
})
