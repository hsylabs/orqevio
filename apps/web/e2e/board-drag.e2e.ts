import type { Locator, Page } from '@playwright/test'
import { OWNER_STATE, behindProxy, createProject, expect, openNewWorkspace, settle, test } from './helpers'

// A card dragged where no column is under the pointer (below a short one, between two) goes to the
// column the pointer is level with, and stays there. It used to jump back and forth between two
// columns, each jump changing their heights, until React gave up and the whole app was replaced by
// an error (React error #185).

const long = (words: number) => Array.from({ length: words }, () => 'palabra').join(' ')
const CARDS = [[long(11), long(3), long(11), long(12)], [long(5)], [long(8), long(12), long(2)]]
const DRAGGED = `Card 0-1 ${long(3)}`

async function board(page: Page, cards = CARDS) {
  const workspaceId = await openNewWorkspace(page, `Drag ${Date.now()}`)
  const boardId = await createProject(page, 'Arrastre')
  const { columns } = (await (await page.request.get(`/api/boards/${boardId}`)).json()) as { columns: Array<{ id: string; name: string }> }
  const ids: Record<string, string> = {}
  for (const [c, titles] of cards.entries()) {
    for (const [i, title] of titles.entries()) {
      const made = (await (await page.request.post(`/api/columns/${columns[c]!.id}/cards`, { data: { title: `Card ${c}-${i} ${title}` } })).json()) as { id: string }
      ids[`${c}-${i}`] = made.id
    }
  }
  await page.goto(`/w/${workspaceId}/b/${boardId}`)
  const column = (index: number) => page.getByRole('region', { name: `Columna ${columns[index]!.name}` })
  await expect(column(0).getByRole('button', { name: `Card 0-0 ${cards[0]![0]}`, exact: true })).toBeVisible()
  return { boardId, columns, column, ids }
}

/** Picks a card up by a point near its left half, as a hand does. */
async function pickUp(page: Page, title: string) {
  const box = (await page.getByRole('button', { name: title, exact: true }).boundingBox())!
  const grab = { x: box.x + 125, y: box.y + 21 }
  await page.mouse.move(grab.x, grab.y)
  await page.mouse.down()
  await page.mouse.move(grab.x + 10, grab.y, { steps: 2 })
}

/** A frame or two, as dnd-kit measures and reacts between one move and the next. */
const frames = (page: Page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))

/** The card ids of a column, in the order the server holds them. */
async function cardsIn(page: Page, boardId: string, columnId: string) {
  const { cards } = (await (await page.request.get(`/api/boards/${boardId}`)).json()) as { cards: Array<{ id: string; columnId: string }> }
  return cards.filter((card) => card.columnId === columnId).map((card) => card.id)
}

/** Lets go of the card and waits for the server to hold where it went. */
async function drop(page: Page, cardId: string) {
  const moved = page.waitForResponse((response) => response.url().endsWith(`/cards/${cardId}/move`))
  await page.mouse.up()
  expect((await moved).status()).toBe(200)
}

/** Drags the second card of the first column below the short column, over the edge of the next one. */
async function restBelowShortColumn(page: Page, column: (index: number) => Locator) {
  const short = (await column(1).boundingBox())!
  await pickUp(page, DRAGGED)
  await page.mouse.move(short.x - 7, short.y + 96, { steps: 1 })
  await frames(page)
  // Below the short column, near its right edge: the dragged card overlaps it and the next one.
  await page.mouse.move(short.x + short.width - 82, short.y + short.height + 46, { steps: 3 })
  await frames(page)
  await expect(column(1).getByRole('button', { name: DRAGGED, exact: true })).toBeVisible()
}

test('a card resting below a short column goes to it, instead of jumping until the app breaks', async ({ page }) => {
  const { column, boardId, columns, ids } = await board(page)
  await restBelowShortColumn(page, column)
  await drop(page, ids['0-1']!)
  expect(await cardsIn(page, boardId, columns[1]!.id)).toContain(ids['0-1'])
})

test('with the completed cards hidden, the same move works and the hidden ones stay', async ({ page }) => {
  const { column, boardId, columns, ids } = await board(page)
  const done: string[] = []
  for (const index of [0, 1]) {
    const made = (await (await page.request.post(`/api/columns/${columns[index]!.id}/cards`, { data: { title: `Terminada ${index}` } })).json()) as { id: string }
    expect((await page.request.patch(`/api/cards/${made.id}`, { data: { completed: true } })).status()).toBe(200)
    done.push(made.id)
  }
  await expect(page.getByRole('button', { name: 'Terminada 1', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Filtrar' }).click()
  await page.getByRole('switch', { name: 'Ocultar completadas' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Terminada 1' })).toHaveCount(0)
  await restBelowShortColumn(page, column)
  await drop(page, ids['0-1']!)
  expect(await cardsIn(page, boardId, columns[0]!.id)).toContain(done[0])
  expect(await cardsIn(page, boardId, columns[1]!.id)).toEqual(expect.arrayContaining([done[1]!, ids['0-1']!]))
})

test('a card dropped well below an empty column goes into it', async ({ page }) => {
  const { column, boardId, columns, ids } = await board(page, [[long(3), long(3)], [long(2)], []])
  const empty = (await column(2).boundingBox())!
  await pickUp(page, `Card 0-1 ${long(3)}`)
  await page.mouse.move(empty.x + empty.width / 2, empty.y + empty.height + 300, { steps: 12 })
  await frames(page)
  await drop(page, ids['0-1']!)
  expect(await cardsIn(page, boardId, columns[2]!.id)).toEqual([ids['0-1']])
})

test('a card dropped on one of a long column takes its place there', async ({ page }) => {
  const { boardId, columns, column, ids } = await board(page, [[long(3)], Array.from({ length: 20 }, () => long(3))])
  const target = (await column(1).getByRole('button', { name: `Card 1-3 ${long(3)}`, exact: true }).boundingBox())!
  await pickUp(page, `Card 0-0 ${long(3)}`)
  await page.mouse.move(target.x + 125, target.y + 21, { steps: 12 })
  await frames(page)
  await drop(page, ids['0-0']!)
  expect((await cardsIn(page, boardId, columns[1]!.id)).indexOf(ids['0-0']!)).toBe(3)
})

test('with the keyboard, a card crosses a board wider than the screen, column by column', async ({ page }) => {
  const { boardId, columns, column, ids } = await board(page, [[long(3), long(14)], [long(20), long(2)], [long(9)]])
  await page.setViewportSize({ width: 700, height: 700 })
  // The window's «resize» can reach the page after a key pressed now, and it cancels a keyboard drag.
  await frames(page)
  const card = page.getByRole('button', { name: `Card 0-1 ${long(14)}`, exact: true })
  await card.focus()
  await page.keyboard.press('Space')
  // The keyboard drag listens for the arrows from the next task on, once it has said it started.
  await expect(page.getByRole('status').filter({ hasText: /Has cogido|columna «/ })).toBeVisible()
  await frames(page)
  for (const index of [1, 2]) {
    await page.keyboard.press('ArrowRight')
    await expect(column(index).getByRole('button', { name: `Card 0-1 ${long(14)}`, exact: true })).toBeVisible()
  }
  const moved = page.waitForResponse((response) => response.url().endsWith(`/cards/${ids['0-1']}/move`))
  await page.keyboard.press('Space')
  expect((await moved).status()).toBe(200)
  expect(await cardsIn(page, boardId, columns[2]!.id)).toContain(ids['0-1'])
})

test('a screen that fails to load says so, and reloading brings it back', async ({ page, browser, baseURL }) => {
  const { columns } = await board(page)
  // Another device, which has not fetched the board's code yet.
  const device = await browser.newContext({ ...behindProxy, baseURL, storageState: OWNER_STATE, locale: 'es-ES', timezoneId: 'Europe/Madrid' })
  try {
    const fresh = await device.newPage()
    await settle(fresh, baseURL!)
    // The board's code fails as it first runs, and is itself from then on: WebKit keeps what it
    // was once answered for a script, and runs that same answer again after a reload.
    await fresh.route('**/assets/BoardPage-*.js', (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        headers: { 'Cache-Control': 'no-store' },
        body: `if (!sessionStorage.getItem('failed')) {
          sessionStorage.setItem('failed', 'once')
          throw new Error('The board could not load')
        }
        export * from '${new URL(route.request().url()).pathname}?again'`,
      }),
    )
    await fresh.goto(page.url())
    await expect(fresh.getByRole('alert').getByRole('heading', { name: 'Algo ha fallado' })).toBeVisible()
    await fresh.getByRole('button', { name: 'Recargar' }).click()
    await expect(fresh.getByRole('region', { name: `Columna ${columns[0]!.name}` })).toBeVisible()
  } finally {
    await device.close()
  }
})
