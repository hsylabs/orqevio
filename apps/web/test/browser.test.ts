import { describe, expect, it } from 'vitest'
import { canViewPdf, vaultBlockers } from '../src/lib/browser'

const browser = (overrides: Record<string, unknown> = {}) =>
  ({ isSecureContext: true, crypto: { subtle: {}, randomUUID: () => 'x' }, Worker: class {}, WebAssembly: {}, ...overrides }) as unknown as typeof globalThis

describe('vault requirements', () => {
  it('are met by a current browser on a secure origin', () => {
    expect(vaultBlockers(browser())).toEqual([])
  })

  it('blame the insecure address first, since it hides WebCrypto', () => {
    expect(vaultBlockers(browser({ isSecureContext: false, crypto: { getRandomValues: () => null } }))).toEqual(['secure_context'])
  })

  it('list every missing feature on an old browser', () => {
    expect(vaultBlockers(browser({ crypto: undefined, Worker: undefined, WebAssembly: undefined }))).toEqual(['webcrypto', 'workers', 'webassembly'])
  })
})

describe('a PDF shown in the page', () => {
  const ua = {
    chrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
    edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0',
    firefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0',
    safari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
    iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  }
  it('is shown where the browser has a viewer that shows one sandboxed: Chrome, Edge, Firefox', () => {
    for (const userAgent of [ua.chrome, ua.edge, ua.firefox]) expect(canViewPdf({ userAgent, pdfViewerEnabled: true }), userAgent).toBe(true)
  })
  it('stays a link without a viewer, or in Safari', () => {
    expect(canViewPdf({ userAgent: ua.chrome, pdfViewerEnabled: false })).toBe(false)
    expect(canViewPdf({ userAgent: ua.firefox })).toBe(false)
    for (const userAgent of [ua.safari, ua.iphone]) expect(canViewPdf({ userAgent, pdfViewerEnabled: true }), userAgent).toBe(false)
  })
})

