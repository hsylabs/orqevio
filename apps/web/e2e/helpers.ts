import path from 'node:path'
import { type APIRequestContext, type Page, test as base, expect } from '@playwright/test'
import { type Refusal, cancelledFontLoad, refusedRequest, unexplainedRefusals } from './browser-noise'

/**
 * A new tab's first navigation, the one that moves it from about:blank to another process,
 * is sometimes lost by the browser. Firefox loses its commit: Juggler reports the
 * navigation as started (twice) and the page loads and renders, but
 * Page.navigationCommitted never arrives, so page.goto waits until the test times out.
 * WebKit, now and then, does not start it at all: the tab stays on about:blank. Every new
 * page therefore first opens a tiny page of the copy, checks that one through the
 * document, and asks again when it is not there; the navigations of the tests are then
 * ordinary, fully tracked ones.
 */
export async function settle(page: Page, baseURL: string) {
  const there = () => page.evaluate(() => location.pathname).catch(() => '')
  for (let attempt = 1; ; attempt++) {
    const arrived = await Promise.race([
      page.goto(`${baseURL}/healthz`, { waitUntil: 'commit', timeout: 10_000 }).then(
        () => true,
        () => false,
      ),
      expect
        .poll(there, { timeout: 10_000 })
        .toBe('/healthz')
        .then(
          () => true,
          () => false,
        ),
    ])
    if (arrived || (await there()) === '/healthz') return
    if (attempt === 3) throw new Error(`A new page never reached ${baseURL}/healthz in three tries`)
  }
}

/**
 * Test fixture that fails the test on any uncaught page error or console error, except what a
 * browser reports although nothing failed (browser-noise.ts): a font download Firefox called off,
 * and a request WebKit refused as the page was left. When a test fails, it also reports the page's load state and the requests still
 * in flight, to explain pages that never finish loading.
 */
export const test = base.extend<{ consoleErrors: string[] }>({
  page: async ({ page, baseURL }, use) => {
    await settle(page, baseURL!)
    await use(page)
  },
  consoleErrors: [
    async ({ page, baseURL }, use, testInfo) => {
      const inFlight = new Map<object, string>()
      page.on('request', (r) => inFlight.set(r, `${r.method()} ${r.url()} (${r.resourceType()}, since ${new Date().toISOString()})`))
      page.on('requestfinished', (r) => inFlight.delete(r))
      page.on('requestfailed', (r) => inFlight.delete(r))
      // Every browser blocks CSP violations, but not all of them log one: report them all.
      await page.addInitScript(() =>
        document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP violation: ${e.effectiveDirective} blocked ${e.blockedURI || 'inline code'} in ${e.sourceFile}`)),
      )
      const errors: string[] = []
      // Requests WebKit refused as the page was left (see refusedRequest): judged once the new
      // documents around them are known. A route changed inside the app loads none.
      const refusals: Refusal[] = []
      const loads: number[] = []
      page.on('domcontentloaded', () => loads.push(Date.now()))
      page.on('pageerror', (e) => {
        if (refusedRequest(`${e.name}: ${e.message}`, baseURL!)) refusals.push({ text: `pageerror: ${e.name}: ${e.message}`, at: Date.now() })
        else errors.push(`pageerror: ${e.message}`)
      })
      page.on('console', (m) => {
        if (m.type() !== 'error' || cancelledFontLoad(m.text())) return
        if (refusedRequest(m.text(), baseURL!)) refusals.push({ text: `console: ${m.text()}`, at: Date.now() })
        else errors.push(`console: ${m.text()}`)
      })
      await use(errors)
      errors.push(...unexplainedRefusals(refusals, loads).map((refusal) => refusal.text))
      if (testInfo.status !== testInfo.expectedStatus) {
        const state = await Promise.race([
          page.evaluate(() => ({
            url: location.href,
            readyState: document.readyState,
            painted: document.getElementById('root')?.childElementCount ?? 0,
            unfinished: performance
              .getEntriesByType('resource')
              .filter((e) => (e as PerformanceResourceTiming).responseEnd === 0)
              .map((e) => e.name),
          })),
          new Promise((resolve) => setTimeout(() => resolve('the page did not answer'), 5000)),
        ]).catch((error: Error) => `the page could not be inspected: ${error.message}`)
        const report = JSON.stringify({ page: state, requestsInFlight: [...inFlight.values()] }, null, 2)
        console.log(`Page diagnostics for "${testInfo.title}":\n${report}`)
        await testInfo.attach('page-diagnostics', { body: report, contentType: 'application/json' })
      }
      expect(errors, 'browser console errors').toEqual([])
    },
    { auto: true },
  ],
})
export { expect }

/**
 * For contexts a test opens itself, which do not take the configuration's options: the
 * password of the reverse proxy in front of the copy, when E2E_BASIC_AUTH gives one.
 */
export const behindProxy = (() => {
  const [username, ...password] = (process.env.E2E_BASIC_AUTH ?? '').split(':')
  return username ? { httpCredentials: { username, password: password.join(':') } } : {}
})()

/** Must match the server's SETUP_CODE; the CI sets both. */
export const SETUP_CODE = process.env.SETUP_CODE ?? 'e2e-setup-code-1234'
/** Browser state of the owner, saved by setup.e2e.ts once the copy is claimed. */
export const OWNER_STATE = path.join(process.cwd(), 'e2e/.auth/owner.json')
/** The owner's current access key, written by setup.e2e.ts. */
export const ACCESS_KEY_FILE = path.join(process.cwd(), 'e2e/.auth/access-key.txt')

/** Each test works in a workspace of its own inside the shared copy. */
export async function openNewWorkspace(page: Page, name: string) {
  const res = await page.request.post('/api/workspaces', { data: { name } })
  expect(res.status(), await res.text()).toBe(201)
  const { id } = (await res.json()) as { id: string }
  await page.goto(`/w/${id}`)
  await expect(page.getByRole('button', { name: 'Nuevo proyecto' }).first()).toBeVisible()
  return id
}

export async function createProject(page: Page, name: string) {
  await page.getByRole('button', { name: 'Nuevo proyecto' }).first().click()
  await page.getByLabel('Nombre').fill(name)
  await page.getByRole('button', { name: 'Crear proyecto' }).click()
  await page.waitForURL(/\/b\/[0-9a-f-]{36}/)
  await expect(page.getByRole('region', { name: 'Columna Por hacer' })).toBeVisible()
  return page.url().split('/b/')[1]!.split('?')[0]!
}

/** Creates a chain of nested pages, each inside the previous one, and returns their ids from the top. */
export async function createPageChain(request: APIRequestContext, projectId: string, levels: number) {
  const ids: string[] = []
  for (let i = 0; i < levels; i++) {
    const res = await request.post(`/api/projects/${projectId}/pages`, { data: { title: `Nivel ${i + 1}`, parentId: ids.at(-1) ?? null } })
    expect(res.status(), await res.text()).toBe(201)
    ids.push(((await res.json()) as { id: string }).id)
  }
  return ids
}

export async function addCard(page: Page, column: string, title: string) {
  await page.getByRole('button', { name: `Añadir tarjeta a ${column}` }).click()
  await page.getByLabel('Título de la tarjeta').fill(title)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: `Columna ${column}` }).getByRole('button', { name: title })).toBeVisible()
  await page.keyboard.press('Escape')
}

/**
 * A finger on (x0, y0) that rests `hold` ms, then slides to (x1, y1) and lifts. Touch events built
 * in the page: Playwright taps, but does not drag a finger.
 */
export async function slide(page: Page, [x0, y0]: [number, number], [x1, y1]: [number, number], hold: number) {
  await page.evaluate(
    async ({ x0, y0, x1, y1, hold }) => {
      const target = document.elementFromPoint(x0, y0)!
      // WebKit has no Touch constructor: it makes touches, and lists of them, the older way.
      type Legacy = { createTouch(...args: unknown[]): Touch; createTouchList(...touches: Touch[]): TouchList }
      const legacy = document as unknown as Legacy
      const modern = (() => {
        try {
          return Boolean(new Touch({ identifier: 1, target, clientX: x0, clientY: y0 }))
        } catch {
          return false
        }
      })()
      const touch = (x: number, y: number) =>
        modern ? new Touch({ identifier: 1, target, clientX: x, clientY: y, pageX: x, pageY: y }) : legacy.createTouch(window, target, 1, x, y, x, y)
      const list = (...touches: Touch[]) => (modern ? touches : legacy.createTouchList(...touches)) as Touch[]
      const fire = (type: string, x: number, y: number) => {
        const at = touch(x, y)
        const down = type === 'touchend' ? list() : list(at)
        target.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: down, targetTouches: down, changedTouches: list(at) }))
      }
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
      fire('touchstart', x0, y0)
      await new Promise((resolve) => setTimeout(resolve, hold))
      for (let i = 1; i <= 12; i++) {
        fire('touchmove', x0 + ((x1 - x0) * i) / 12, y0 + ((y1 - y0) * i) / 12)
        await frame()
      }
      await new Promise((resolve) => setTimeout(resolve, 150))
      fire('touchend', x1, y1)
    },
    { x0, y0, x1, y1, hold },
  )
}
