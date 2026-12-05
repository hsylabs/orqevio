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
    iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Mobile/15E148 Safari/604.1',
    // Safari on an iPad, as it said it was on iPadOS 26.2: as a Mac does.
    ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Safari/605.1.15',
    iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/142.0.7444.77 Mobile/15E148 Safari/604.1',
    iphoneFirefox: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/145.0 Mobile/15E148 Safari/605.1.15',
    iphoneEdge: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 EdgiOS/142.0.3595.65 Mobile/15E148 Safari/605.1.15',
    ipadChrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/142.0.7444.77 Safari/604.1',
    // An app's own browser on an iPhone says nothing of Safari.
    iphoneApp: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/500.0]',
    // Edge as a Mac says it is, which an iPad in desktop mode may say too.
    macEdge: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0',
  }
  it('is shown where the browser has a viewer that shows one sandboxed: Chrome, Edge, Firefox', () => {
    for (const userAgent of [ua.chrome, ua.edge, ua.firefox]) expect(canViewPdf({ userAgent, pdfViewerEnabled: true }), userAgent).toBe(true)
  })
  it('stays a link without a viewer, or in Safari', () => {
    expect(canViewPdf({ userAgent: ua.chrome, pdfViewerEnabled: false })).toBe(false)
    expect(canViewPdf({ userAgent: ua.firefox })).toBe(false)
    for (const userAgent of [ua.safari, ua.iphone]) expect(canViewPdf({ userAgent, pdfViewerEnabled: true }), userAgent).toBe(false)
  })
  it('stays a link on an iPhone or an iPad in every browser, Safari underneath', () => {
    for (const userAgent of [ua.iphone, ua.iphoneChrome, ua.iphoneFirefox, ua.iphoneEdge, ua.iphoneApp, ua.ipad, ua.ipadChrome]) {
      expect(canViewPdf({ userAgent, pdfViewerEnabled: true, maxTouchPoints: 5 }), userAgent).toBe(false)
    }
    // Told by the device, not by Safari's name: an app's own browser names no Safari.
    expect(canViewPdf({ userAgent: ua.iphoneApp, pdfViewerEnabled: true })).toBe(false)
    // An iPad may say it is any browser on a Mac: only its touch screen gives it away.
    expect(canViewPdf({ userAgent: ua.macEdge, pdfViewerEnabled: true, maxTouchPoints: 5 })).toBe(false)
    expect(canViewPdf({ userAgent: ua.macEdge, pdfViewerEnabled: true, maxTouchPoints: 0 })).toBe(true)
  })
  it('still shows one on a computer with a touch screen, or a Mac without one', () => {
    expect(canViewPdf({ userAgent: ua.edge, pdfViewerEnabled: true, maxTouchPoints: 10 })).toBe(true)
    expect(canViewPdf({ userAgent: ua.chrome, pdfViewerEnabled: true, maxTouchPoints: 0 })).toBe(true)
  })
})

