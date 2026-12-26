import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { ACCESS_KEY_FILE, expect, openNewWorkspace, test } from './helpers'

const PAGE = ['فقرة باللغة العربية.', '', 'An English paragraph.', '', '- بند أول', '- second item', '', '> اقتباس قصير'].join('\n')

// In Arabic the app is laid out from right to left, and each block of a text reads in its own
// direction whatever the language of the app.
test('the app in Arabic is mirrored, and each block of a text keeps its own direction', async ({ page }, testInfo) => {
  const workspaceId = await openNewWorkspace(page, 'Árabe E2E')
  await page.request.patch('/api/account', { data: { locale: 'ar' } })
  try {
    const project = (await (await page.request.post(`/api/workspaces/${workspaceId}/projects`, { data: { name: 'إطلاق المنتج' } })).json()) as { id: string }
    const board = (await (await page.request.post(`/api/projects/${project.id}/boards`, { data: { name: 'العمل' } })).json()) as { id: string }
    const { columns } = (await (await page.request.get(`/api/boards/${board.id}`)).json()) as { columns: Array<{ id: string; name: string }> }
    const title = 'مراجعة خطة الإطلاق'
    expect((await page.request.post(`/api/columns/${columns[0]!.id}/cards`, { data: { title } })).status()).toBe(201)
    const doc = (await (await page.request.post(`/api/projects/${project.id}/pages`, { data: { title: 'ملاحظات', content: PAGE } })).json()) as { id: string }

    await page.goto(`/w/${workspaceId}/b/${board.id}`)
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar')
    // The first column is the one on the right.
    const column = (index: number) => page.getByRole('region', { name: new RegExp(columns[index]!.name) })
    await expect(column(1)).toBeVisible()
    expect((await column(0).boundingBox())!.x).toBeGreaterThan((await column(1).boundingBox())!.x)
    await page.screenshot({ path: testInfo.outputPath('tablero.png'), animations: 'disabled' })

    // A name cut short in another script keeps its beginning, and loses its end.
    const long = 'Quarterly roadmap for the whole product organisation'
    expect((await page.request.post(`/api/workspaces/${workspaceId}/projects`, { data: { name: long } })).status()).toBe(201)
    const name = page.locator('[data-project-name]', { hasText: long })
    await expect(name).toBeVisible()
    const starts = await name.evaluate((element) => {
      const range = document.createRange()
      range.setStart(element.firstChild!, 0)
      range.setEnd(element.firstChild!, 1)
      return {
        cut: element.scrollWidth > element.clientWidth,
        // What makes every browser cut it on its right, and mark it there.
        direction: getComputedStyle(element).direction,
        from: Math.round(range.getBoundingClientRect().left - element.getBoundingClientRect().left),
      }
    })
    expect(starts).toEqual({ cut: true, direction: 'ltr', from: 0 })

    // A line of several names keeps the app's order, whatever script its first name is in.
    const latin = (await (await page.request.post(`/api/workspaces/${workspaceId}/projects`, { data: { name: 'Website' } })).json()) as { id: string }
    const site = (await (await page.request.post(`/api/projects/${latin.id}/boards`, { data: { name: 'العمل' } })).json()) as { id: string }
    const lanes = ((await (await page.request.get(`/api/boards/${site.id}`)).json()) as { columns: Array<{ id: string }> }).columns
    const due = (await (await page.request.post(`/api/columns/${lanes[0]!.id}/cards`, { data: { title: 'Landing page' } })).json()) as { id: string }
    expect((await page.request.patch(`/api/cards/${due.id}`, { data: { dueAt: new Date(Date.now() + 86_400_000).toISOString() } })).ok()).toBe(true)
    await page.goto(`/w/${workspaceId}`)
    const names = page.getByRole('link', { name: /Landing page/ }).locator('bdi')
    await expect(names).toHaveCount(3)
    expect((await names.nth(0).boundingBox())!.x).toBeGreaterThan((await names.nth(2).boundingBox())!.x)
    await page.goto(`/w/${workspaceId}/b/${board.id}`)

    // The card opens from the other side.
    await page.getByRole('button', { name: title }).first().click()
    const sheet = page.getByRole('dialog')
    await expect(sheet.getByRole('textbox').first()).toHaveValue(title)
    await expect.poll(async () => (await sheet.boundingBox())!.x).toBeLessThan(10)
    await page.screenshot({ path: testInfo.outputPath('tarjeta.png'), animations: 'disabled' })
    await page.keyboard.press('Escape')

    const text = page.locator('.orq-prose[contenteditable="true"]')
    const arabic = text.getByText('فقرة باللغة العربية.')
    const english = text.getByText('An English paragraph.')
    const directions = async () => {
      await expect(arabic).toHaveCSS('direction', 'rtl')
      await expect(english).toHaveCSS('direction', 'ltr')
      await expect(text.locator('ul')).toHaveCSS('direction', 'rtl')
      // The English item takes its bullet along, next to its text.
      await expect(text.getByRole('listitem').filter({ hasText: 'second item' })).toHaveCSS('direction', 'ltr')
      await expect(text.locator('blockquote')).toHaveCSS('direction', 'rtl')
    }
    await page.goto(`/w/${workspaceId}/d/${doc.id}`)
    await directions()
    // The block handle is where lines start: on the right.
    await english.hover()
    const handle = page.getByRole('button', { name: 'خيارات الكتلة' })
    await expect(handle).toBeVisible()
    const line = (await english.boundingBox())!
    expect((await handle.boundingBox())!.x).toBeGreaterThanOrEqual(line.x + line.width - 2)
    await page.screenshot({ path: testInfo.outputPath('documento.png'), animations: 'disabled' })

    // With the app in Spanish, the same text reads the same way.
    await page.request.patch('/api/account', { data: { locale: 'es' } })
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
    await directions()
    await page.screenshot({ path: testInfo.outputPath('documento-en-castellano.png'), animations: 'disabled' })
  } finally {
    await page.request.patch('/api/account', { data: { locale: 'es' } })
  }
})

/** A frame or two, as dnd-kit measures and reacts between one move and the next. */
const frames = (page: Page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))

test('in Arabic, a dragged card takes the board along to the columns further left', async ({ page }) => {
  const workspaceId = await openNewWorkspace(page, `سحب ${Date.now()}`)
  await page.request.patch('/api/account', { data: { locale: 'ar' } })
  try {
    const project = (await (await page.request.post(`/api/workspaces/${workspaceId}/projects`, { data: { name: 'مشروع' } })).json()) as { id: string }
    const boardId = ((await (await page.request.post(`/api/projects/${project.id}/boards`, { data: { name: 'العمل' } })).json()) as { id: string }).id
    for (const name of ['رابع', 'خامس']) expect((await page.request.post(`/api/boards/${boardId}/columns`, { data: { name } })).status()).toBe(201)
    const read = async () => (await (await page.request.get(`/api/boards/${boardId}`)).json()) as { columns: Array<{ id: string; name: string }>; cards: Array<{ id: string; columnId: string }> }
    const { columns } = await read()
    const last = columns.at(-1)!
    const titles = ['بطاقة بالفأرة', 'بطاقة بلوحة المفاتيح']
    const ids: string[] = []
    for (const title of titles) ids.push(((await (await page.request.post(`/api/columns/${columns[0]!.id}/cards`, { data: { title } })).json()) as { id: string }).id)

    await page.setViewportSize({ width: 900, height: 700 })
    await page.goto(`/w/${workspaceId}/b/${boardId}`)
    const column = (index: number) => page.getByRole('region', { name: new RegExp(columns[index]!.name) })
    const scroller = column(0).locator('xpath=..')
    const scrolled = () => scroller.evaluate((element) => element.scrollLeft)
    const hidden = () => scroller.evaluate((element) => element.scrollWidth - element.clientWidth)
    const cardsOfLast = async () => (await read()).cards.filter((card) => card.columnId === last.id).map((card) => card.id)

    // With the mouse: held by the left edge, the board scrolls to its end.
    const box = (await page.getByRole('button', { name: titles[0]!, exact: true }).boundingBox())!
    await page.mouse.move(box.x + box.width - 60, box.y + 20)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width - 80, box.y + 20, { steps: 2 })
    const area = (await scroller.boundingBox())!
    await page.mouse.move(area.x + 12, box.y + 60, { steps: 12 })
    await expect.poll(async () => (await scrolled()) + (await hidden())).toBeLessThan(2)
    const end = (await column(columns.length - 1).boundingBox())!
    await page.mouse.move(end.x + end.width / 2, end.y + 60, { steps: 6 })
    await frames(page)
    await page.mouse.up()
    await expect.poll(cardsOfLast).toContain(ids[0])

    // With the keyboard: the left arrow goes to the next column, which comes into view.
    await scroller.evaluate((element) => element.scrollTo({ left: 0 }))
    await page.getByRole('button', { name: titles[1]!, exact: true }).focus()
    await page.keyboard.press('Space')
    await expect(page.getByRole('status').filter({ hasText: titles[1]! })).toBeVisible()
    await frames(page)
    for (let index = 1; index < columns.length; index++) {
      await page.keyboard.press('ArrowLeft')
      await expect(column(index).getByRole('button', { name: titles[1]!, exact: true })).toBeVisible()
      await frames(page)
    }
    await expect.poll(async () => column(columns.length - 1).evaluate((element) => element.getBoundingClientRect().left)).toBeGreaterThanOrEqual(0)
    await page.keyboard.press('Space')
    await expect.poll(cardsOfLast).toContain(ids[1])
  } finally {
    await page.request.patch('/api/account', { data: { locale: 'es' } })
  }
})

test('in Arabic, what is typed in the vault keeps its order', async ({ page }) => {
  test.setTimeout(90_000)
  // From no vault, and leaving none behind: there is one for the owner.
  const accessKey = (await readFile(ACCESS_KEY_FILE, 'utf8')).trim()
  const reset = async () => expect((await page.request.post('/api/vault/reset', { data: { accessKey } })).status()).toBe(204)
  await reset()
  const workspaceId = await openNewWorkspace(page, 'خزنة E2E')
  await page.request.patch('/api/account', { data: { locale: 'ar' } })
  try {
    await page.goto(`/w/${workspaceId}/vault`)
    const password = page.getByLabel('كلمة المرور الرئيسية', { exact: true })
    await expect(password).toHaveAttribute('dir', 'ltr')
    await password.fill('123 456 789 000')
    await page.getByLabel('أعد إدخال كلمة المرور الرئيسية').fill('123 456 789 000')
    await page.getByRole('button', { name: 'إنشاء الخزنة' }).click()
    await expect(page.locator('p.select-all')).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('p.select-all')).toHaveCSS('direction', 'ltr')
    await page.getByLabel('حفظته في مكان آمن خارج Orqevio.').check()
    await page.getByRole('button', { name: 'فتح خزنتي' }).click()

    await page.getByRole('button', { name: 'حساب دخول جديد' }).click()
    await page.getByLabel('الاسم').fill('البنك')
    const username = page.getByLabel('اسم المستخدم أو البريد الإلكتروني')
    await username.fill('+34 600 123 456')
    await expect(username).toHaveCSS('direction', 'ltr')
    await page.getByLabel('الملاحظات').fill('10 - 20\nملاحظة')
    await page.getByRole('button', { name: 'تشفير وحفظ' }).click()
    await expect(page.getByRole('heading', { name: 'البنك' })).toBeVisible()
    await expect(page.getByText('+34 600 123 456').first()).toBeVisible()
    await expect(page.getByText('10 - 20')).toHaveCSS('unicode-bidi', 'plaintext')
  } finally {
    await page.request.patch('/api/account', { data: { locale: 'es' } })
    await reset()
  }
})
