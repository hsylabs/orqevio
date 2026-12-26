import { expect, openNewWorkspace, test } from './helpers'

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
