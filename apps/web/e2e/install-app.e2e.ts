import { expect, test } from './helpers'

// The copy can be installed as an app: a manifest with its icons, served with the right types.
test('the page links a manifest a browser can install from, and its icons', async ({ page, browserName }) => {
  await page.goto('/')
  const href = (await page.locator('link[rel="manifest"]').getAttribute('href'))!
  const response = await page.request.get(href)
  expect(response.headers()['content-type']).toContain('application/manifest+json')
  const manifest = (await response.json()) as { name: string; display: string; start_url: string; icons: Array<{ src: string; type: string; sizes: string; purpose?: string }> }
  expect(manifest).toMatchObject({ name: 'Orqevio', display: 'standalone', start_url: '/' })
  expect(manifest.icons.filter((icon) => icon.type === 'image/png').map((icon) => `${icon.sizes} ${icon.purpose ?? 'any'}`)).toEqual(['192x192 any', '512x512 any', '192x192 maskable', '512x512 maskable'])

  const touch = (await page.locator('link[rel="apple-touch-icon"]').getAttribute('href'))!
  for (const src of [...manifest.icons.map((icon) => icon.src), touch]) {
    const icon = await page.request.get(src)
    expect(icon.ok(), src).toBe(true)
    expect(icon.headers()['content-type'], src).toMatch(/^image\//)
  }

  // What Chrome itself finds wrong with installing it (only it can be asked).
  if (browserName !== 'chromium') return
  const devtools = await page.context().newCDPSession(page)
  const parsed = await devtools.send('Page.getAppManifest')
  expect(parsed.errors).toEqual([])
  const { installabilityErrors } = await devtools.send('Page.getInstallabilityErrors')
  // A test's browser context is like a private window, where nothing is installed.
  expect(installabilityErrors.map((error) => error.errorId).filter((id) => id !== 'in-incognito')).toEqual([])
})
