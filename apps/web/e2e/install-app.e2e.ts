import { expect, test } from './helpers'

// The copy can be installed as an app: a manifest with its icons, served with the right types.
test('the page links a manifest a browser can install from, and its icons', async ({ page }) => {
  await page.goto('/')
  const href = (await page.locator('link[rel="manifest"]').getAttribute('href'))!
  const response = await page.request.get(href)
  expect(response.headers()['content-type']).toContain('application/manifest+json')
  const manifest = (await response.json()) as { name: string; display: string; start_url: string; icons: Array<{ src: string; type: string; sizes: string; purpose?: string }> }
  expect(manifest).toMatchObject({ name: 'Orqevio', display: 'standalone', start_url: '/' })
  expect(manifest.icons.filter((icon) => icon.type === 'image/png').map((icon) => `${icon.sizes} ${icon.purpose ?? 'any'}`)).toEqual(['192x192 any', '512x512 any', '192x192 maskable', '512x512 maskable'])

  const touch = (await page.locator('link[rel="apple-touch-icon"]').getAttribute('href'))!
  for (const { src, sizes } of [...manifest.icons, { src: touch, sizes: '180x180' }]) {
    const icon = await page.request.get(src)
    expect(icon.ok(), src).toBe(true)
    expect(icon.headers()['content-type'], src).toMatch(/^image\//)
    // A PNG says its size in its header: the one the manifest declares.
    if (!src.endsWith('.png')) continue
    const bytes = await icon.body()
    expect(`${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`, src).toBe(sizes)
  }
})
