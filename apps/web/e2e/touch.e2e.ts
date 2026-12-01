import type { Page } from '@playwright/test'
import { expect, openNewWorkspace, slide, test } from './helpers'

// A phone: a finger instead of a mouse, and a narrow screen.
test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

const centre = async (page: Page, title: string) => {
  const box = (await page.getByRole('button', { name: title, exact: true }).boundingBox())!
  return [box.x + box.width / 2, box.y + box.height / 2] as [number, number]
}

test('on a phone, a card is dragged by resting a finger on it, and moved up or down from its sheet', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const workspaceId = await openNewWorkspace(page, 'Móvil E2E')
  const project = (await (await page.request.post(`/api/workspaces/${workspaceId}/projects`, { data: { name: 'Recados', color: 'jade' } })).json()) as { id: string }
  const boardId = ((await (await page.request.post(`/api/projects/${project.id}/boards`, { data: { name: 'Calle' } })).json()) as { id: string }).id
  // On a phone the sidebar is folded away: open it, then the board.
  await page.getByRole('button', { name: 'Alternar barra lateral' }).first().click()
  await page.getByRole('navigation').getByRole('link', { name: /^Calle/ }).click()
  await page.waitForURL(`**/b/${boardId}`)
  const { columns } = (await (await page.request.get(`/api/boards/${boardId}`)).json()) as { columns: Array<{ id: string }> }
  for (const title of ['Uno', 'Dos', 'Tres']) {
    expect((await page.request.post(`/api/columns/${columns[0]!.id}/cards`, { data: { title } })).status()).toBe(201)
  }
  const order = async () => {
    const board = (await (await page.request.get(`/api/boards/${boardId}`)).json()) as { cards: Array<{ title: string; columnId: string }> }
    return board.cards.filter((c) => c.columnId === columns[0]!.id).map((c) => c.title)
  }
  await expect(page.getByRole('button', { name: 'Tres', exact: true })).toBeVisible()

  // A quick swipe is for scrolling: nothing moves.
  await slide(page, await centre(page, 'Uno'), (await centre(page, 'Tres')).map((v, i) => (i ? v + 20 : v)) as [number, number], 0)
  await page.waitForTimeout(500)
  expect(await order()).toEqual(['Uno', 'Dos', 'Tres'])

  // Resting the finger a moment picks the card up: below «Tres» it goes.
  const [x, y] = await centre(page, 'Tres')
  await slide(page, await centre(page, 'Uno'), [x, y + 24], 400)
  await expect.poll(order).toEqual(['Dos', 'Tres', 'Uno'])
  await page.screenshot({ path: testInfo.outputPath('1-arrastrada-con-el-dedo.png'), animations: 'disabled' })

  // From its sheet, one place up, without dragging.
  await page.getByRole('button', { name: 'Uno', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Por hacer/ }).click()
  await expect(page.getByRole('menuitem', { name: 'Bajar' })).toBeDisabled()
  await page.screenshot({ path: testInfo.outputPath('2-subir-y-bajar.png'), animations: 'disabled' })
  await page.getByRole('menuitem', { name: 'Subir' }).click()
  await expect.poll(order).toEqual(['Dos', 'Uno', 'Tres'])
})
