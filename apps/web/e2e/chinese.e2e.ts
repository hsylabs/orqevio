import { expect, openNewWorkspace, test } from './helpers'

// In Traditional Chinese: the app in the language, default columns in it, titles that break between
// phrases, and a search that finds a word in the middle of a run of text.
test('the app in Traditional Chinese finds a word in the middle of a title and breaks it between phrases', async ({ page }, testInfo) => {
  const workspaceId = await openNewWorkspace(page, '中文 E2E')
  await page.request.patch('/api/account', { data: { locale: 'zh-Hant' } })
  try {
    const project = (await (await page.request.post(`/api/workspaces/${workspaceId}/projects`, { data: { name: '產品發布' } })).json()) as { id: string }
    const board = (await (await page.request.post(`/api/projects/${project.id}/boards`, { data: { name: '工作' } })).json()) as { id: string }
    const { columns } = (await (await page.request.get(`/api/boards/${board.id}`)).json()) as { columns: Array<{ id: string; name: string }> }
    expect(columns.map((column) => column.name)).toEqual(['待辦', '進行中', '已完成'])
    const title = '整理上週會議的決議事項並寄給所有參與者'
    for (const card of [title, '更新網站首頁']) expect((await page.request.post(`/api/columns/${columns[0]!.id}/cards`, { data: { title: card } })).status()).toBe(201)

    await page.goto(`/w/${workspaceId}/b/${board.id}`)
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant')
    await expect(page.getByRole('region', { name: /待辦/ })).toBeVisible()
    // BudouX marks where the title may break, in every browser.
    await expect(page.locator('.orq-phrases', { hasText: title }).locator('wbr')).not.toHaveCount(0)
    await page.screenshot({ path: testInfo.outputPath('tablero.png'), animations: 'disabled' })

    await page.keyboard.press('ControlOrMeta+k')
    const palette = page.getByRole('dialog', { name: '搜尋' })
    await palette.getByRole('combobox').fill('決議事項')
    const found = palette.getByRole('option', { name: /整理上週會議的決議事項/ })
    await expect(found).toBeVisible()
    await expect(palette.getByRole('option', { name: /更新網站首頁/ })).toHaveCount(0)
    await page.screenshot({ path: testInfo.outputPath('busqueda.png'), animations: 'disabled' })
    // Two characters, in the middle.
    await palette.getByRole('combobox').fill('決議')
    await expect(found).toBeVisible()
    await found.click()
    await expect(page.getByRole('dialog').getByRole('textbox').first()).toHaveValue(title)
  } finally {
    await page.request.patch('/api/account', { data: { locale: 'es' } })
  }
})
