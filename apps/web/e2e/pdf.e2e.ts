import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { Page } from '@playwright/test'
import { createProject, expect, openNewWorkspace, settle, test } from './helpers'

// A PDF attached here shows under its link in the browser's own viewer, where the browser has one
// that shows it sandboxed (Chrome, Edge, Firefox on a computer); elsewhere, Safari and any browser
// on an iPhone or an iPad included, it stays a link. The server sends it for viewing only when it
// is one, framed by the app alone and still sandboxed.

const PDF = { name: 'hola.pdf', mimeType: 'application/pdf', buffer: readFileSync(path.join(process.cwd(), 'e2e/fixtures/hola.pdf')) }

/**
 * Says the browser has a PDF viewer. The browsers run for the tests have none (Chromium without a
 * window, Firefox with its viewer turned off): what the app does with one is what is checked here.
 */
const withViewer = (page: Page) => page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'pdfViewerEnabled', { get: () => true }))

async function pageWithPdf(page: Page) {
  const workspace = (await (await page.request.post('/api/workspaces', { data: { name: 'PDF E2E' } })).json()) as { id: string }
  const project = (await (await page.request.post(`/api/workspaces/${workspace.id}/projects`, { data: { name: 'Notas' } })).json()) as { id: string }
  const made = (await (await page.request.post(`/api/projects/${project.id}/pages`, { data: { title: 'Facturas' } })).json()) as { id: string }
  const uploaded = await page.request.post(`/api/pages/${made.id}/attachments`, { headers: { 'Content-Type': PDF.mimeType, 'X-File-Name': PDF.name }, data: PDF.buffer })
  expect(uploaded.status(), await uploaded.text()).toBe(201)
  const url = ((await uploaded.json()) as { url: string }).url
  expect((await page.request.patch(`/api/pages/${made.id}`, { data: { content: `Antes\n\n[hola.pdf](${url})\n\nDespués`, baseVersion: 1 } })).status()).toBe(200)
  return { workspaceId: workspace.id, pageId: made.id, url }
}

test('a PDF shows under its link in the browser’s viewer, sent framed by the app alone and sandboxed', async ({ page, browserName }, testInfo) => {
  await withViewer(page)
  const { workspaceId, pageId, url } = await pageWithPdf(page)
  await page.goto(`/w/${workspaceId}/d/${pageId}`)
  const editor = page.getByRole('textbox', { name: 'Contenido de la página' })
  await expect(editor.getByRole('link', { name: 'hola.pdf' })).toBeVisible()
  const frame = editor.locator('.orq-media iframe')
  if (browserName === 'webkit') {
    // Safari: its viewer leaves a PDF sent sandboxed blank; it stays a link.
    await expect(frame).toHaveCount(0)
    return
  }
  await expect(frame).toHaveAttribute('src', `${url}?view`)
  await expect(frame).toHaveAttribute('title', 'PDF: hola.pdf')
  await page.screenshot({ path: testInfo.outputPath('pdf-viewer.png') })

  // What the frame is sent: the PDF, inline, framed only by the app, sandboxed, never sniffed.
  const viewed = await page.request.get(`${url}?view`)
  expect(viewed.status()).toBe(200)
  expect(viewed.headers()).toMatchObject({
    'content-type': 'application/pdf',
    'x-frame-options': 'SAMEORIGIN',
    'content-security-policy': "default-src 'none'; frame-ancestors 'self'; sandbox",
    'x-content-type-options': 'nosniff',
  })
  expect(viewed.headers()['content-disposition']).toMatch(/^inline/)
  // Its link is still a download.
  const linked = await page.request.get(url)
  expect([linked.headers()['content-disposition']?.split(';')[0], linked.headers()['x-frame-options']]).toEqual(['attachment', 'DENY'])
})

test('on an iPhone or an iPad, a PDF stays a link in any browser', async ({ page, browserName, baseURL }) => {
  test.skip(browserName === 'webkit', 'Safari keeps a PDF a link anyway')
  const { workspaceId, pageId, url } = await pageWithPdf(page)
  const edgeOnMac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0'
  const devices = [
    // Chrome on an iPhone: Safari underneath.
    { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/142.0.7444.77 Mobile/15E148 Safari/604.1', maxTouchPoints: 5, viewer: false },
    // An iPad that says it is Edge on a Mac: only its touch screen tells it apart.
    { userAgent: edgeOnMac, maxTouchPoints: 5, viewer: false },
    // The same on a Mac, with no touch screen, keeps the viewer: what the tab is told reaches the app.
    { userAgent: edgeOnMac, maxTouchPoints: 0, viewer: true },
  ]
  for (const device of devices) {
    const tab = await page.context().newPage()
    const errors: string[] = []
    tab.on('pageerror', (e) => errors.push(e.message))
    await withViewer(tab)
    await tab.addInitScript((d) => {
      Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => d.userAgent })
      Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => d.maxTouchPoints })
    }, device)
    await settle(tab, baseURL!)
    await tab.goto(`/w/${workspaceId}/d/${pageId}`)
    const editor = tab.getByRole('textbox', { name: 'Contenido de la página' })
    await expect(editor.getByRole('link', { name: 'hola.pdf' })).toBeVisible()
    if (device.viewer) await expect(editor.locator('.orq-media iframe')).toHaveAttribute('src', `${url}?view`)
    else await expect(editor.locator('.orq-media'), `${device.userAgent} · ${device.maxTouchPoints}`).toHaveCount(0)
    expect(errors).toEqual([])
    await tab.close()
  }
})

test('without a PDF viewer, a PDF stays a link', async ({ page }) => {
  const { workspaceId, pageId } = await pageWithPdf(page)
  await page.goto(`/w/${workspaceId}/d/${pageId}`)
  const editor = page.getByRole('textbox', { name: 'Contenido de la página' })
  await expect(editor.getByRole('link', { name: 'hola.pdf' })).toBeVisible()
  await expect(editor.locator('.orq-media')).toHaveCount(0)
})

test('in a card, its description and its comments show a PDF of the card', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Safari keeps a PDF a link')
  await withViewer(page)
  const workspaceId = await openNewWorkspace(page, 'PDF tarjeta E2E')
  const boardId = await createProject(page, 'Notas')
  const columns = ((await (await page.request.get(`/api/boards/${boardId}`)).json()) as { columns: Array<{ id: string }> }).columns
  const card = (await (await page.request.post(`/api/columns/${columns[0]!.id}/cards`, { data: { title: 'Factura' } })).json()) as { id: string }
  const uploaded = await page.request.post(`/api/cards/${card.id}/attachments`, { headers: { 'Content-Type': PDF.mimeType, 'X-File-Name': PDF.name }, data: PDF.buffer })
  const url = ((await uploaded.json()) as { url: string }).url
  await page.request.patch(`/api/cards/${card.id}`, { data: { description: `La factura:\n\n[hola.pdf](${url})` } })
  await page.request.post(`/api/cards/${card.id}/comments`, { data: { body: `Aquí está:\n\n[hola.pdf](${url})` } })
  await page.goto(`/w/${workspaceId}/b/${boardId}?card=${card.id}`)
  await expect(page.getByRole('textbox', { name: 'Descripción de la tarjeta' }).locator('.orq-media iframe')).toHaveAttribute('src', `${url}?view`)
  await expect(page.locator('.orq-prose--note').filter({ hasText: 'Aquí está:' }).locator('.orq-media iframe')).toHaveAttribute('src', `${url}?view`)
})
