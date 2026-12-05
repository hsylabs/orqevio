/**
 * What the vault needs from the browser, which the rest of the app does not:
 * WebCrypto (only offered on secure origins: https:// or localhost), Web Workers
 * and WebAssembly (Argon2id runs in a worker).
 */
export type VaultBlocker = 'secure_context' | 'webcrypto' | 'workers' | 'webassembly'

export function vaultBlockers(env: typeof globalThis = globalThis): VaultBlocker[] {
  // An http:// address other than localhost hides WebCrypto: say so, not that it is missing.
  if (env.isSecureContext === false) return ['secure_context']
  const missing: VaultBlocker[] = []
  if (!env.crypto?.subtle || typeof env.crypto.randomUUID !== 'function') missing.push('webcrypto')
  if (typeof env.Worker === 'undefined') missing.push('workers')
  if (typeof env.WebAssembly === 'undefined') missing.push('webassembly')
  return missing
}

/**
 * Whether a PDF is shown in the page, in the browser's own viewer: where it says it has one
 * (navigator.pdfViewerEnabled), and that viewer shows a PDF sent sandboxed in a frame, as
 * Orqevio sends it. Chrome, Edge and Firefox on a computer do. Apple's are left out, as tried on
 * Safari 27 and iOS 26: on a Mac the frame stays blank, and on an iPhone or an iPad, where every
 * browser is Safari underneath, it shows the first page alone. There a PDF stays a link to download it.
 */
export function canViewPdf(nav: Pick<Navigator, 'userAgent'> & { pdfViewerEnabled?: boolean; maxTouchPoints?: number } = navigator) {
  if (nav.pdfViewerEnabled !== true) return false
  const ua = nav.userAgent
  // An iPad asks for pages as a Mac does, and only its touch screen tells it apart.
  const ios = /\b(iPhone|iPad|iPod)\b/.test(ua) || (/\bMacintosh\b/.test(ua) && (nav.maxTouchPoints ?? 0) > 1)
  const safari = /Safari\//.test(ua) && !/(Chrome|Chromium|Edg|Firefox|OPR|SamsungBrowser)\//.test(ua)
  return !ios && !safari
}

