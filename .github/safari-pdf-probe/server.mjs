// Temporary probe: does Safari show a PDF in a frame when it is sent as Orqevio sends it?
// Case A mirrors the app today (CSP with `sandbox`); case B is the same without `sandbox`.
import fs from 'node:fs'
import http from 'node:http'

const hola = fs.readFileSync(process.argv[2])

/** A small PDF of several pages, each small enough that all of them fit in the frame. */
function makePdf(texts) {
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${texts.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] /Count ${texts.length} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
  texts.forEach((text, i) => {
    const stream = `BT /F1 24 Tf 20 40 Td (${text}) Tj ET`
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 240 100] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`)
    objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
  })
  let out = '%PDF-1.4\n'
  const offsets = objs.map((o, i) => {
    const at = out.length
    out += `${i + 1} 0 obj\n${o}\nendobj\n`
    return at
  })
  const xref = out.length
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}
const pages = makePdf(['Page 1 of 3', 'Page 2 of 3', 'Page 3 of 3'])
const port = Number(process.argv[3] ?? 8080)
const origin = `http://localhost:${port}`

// Same as apps/server/src/http/security.ts for an http:// copy.
const appHeaders = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self' ${origin.replace(/^http/, 'ws')}`,
    "worker-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; '),
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-DNS-Prefetch-Control': 'off',
  'X-Download-Options': 'noopen',
  'X-Permitted-Cross-Domain-Policies': 'none',
  'Origin-Agent-Cluster': '?1',
}

const page = (title, body) =>
  `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>` +
  `<style>body{font:16px -apple-system,sans-serif;margin:12px}iframe{display:block;width:100%;height:70vh;border:2px solid #888}</style></head><body>${body}</body></html>`

const cases = {
  A: "default-src 'none'; frame-ancestors 'self'; sandbox",
  B: "default-src 'none'; frame-ancestors 'self'",
  M: "default-src 'none'; frame-ancestors 'self'; sandbox",
}

function send(res, status, headers, body) {
  res.writeHead(status, { ...appHeaders, ...headers })
  res.end(body)
}

http
  .createServer((req, res) => {
    const url = new URL(req.url, origin)
    const dest = req.headers['sec-fetch-dest'] ?? '-'
    const range = req.headers.range ?? '-'
    res.on('finish', () => console.log(`${new Date().toISOString()} ${req.method} ${req.url} dest=${dest} range=${range} -> ${res.statusCode}`))

    const framed = url.pathname.match(/^\/([ABM])\.html$/)
    if (framed) {
      const name = framed[1]
      const sandbox = name === 'B' ? 'without sandbox' : 'with sandbox (as Orqevio today)'
      const expect = name === 'M' ? 'pages 1, 2 and 3' : '«Hola»'
      return send(res, 200, { 'Content-Type': 'text/html; charset=utf-8' }, page(`Case ${name}`, `<h1>Case ${name}: PDF ${sandbox}</h1><p>The frame below should show ${expect}.</p><iframe src="/file/${name}.pdf?view" loading="lazy" referrerpolicy="same-origin" title="PDF: hola.pdf"></iframe>`))
    }
    if (url.pathname === '/info.html') {
      return send(res, 200, { 'Content-Type': 'text/html; charset=utf-8' }, page('Info', '<h1>Browser</h1><pre id="out"></pre><script src="/info.js"></script>'))
    }
    if (url.pathname === '/info.js') {
      return send(res, 200, { 'Content-Type': 'text/javascript' }, "document.getElementById('out').textContent = 'userAgent: ' + navigator.userAgent + '\\npdfViewerEnabled: ' + navigator.pdfViewerEnabled + '\\nmaxTouchPoints: ' + navigator.maxTouchPoints; document.title = 'pdfViewerEnabled=' + navigator.pdfViewerEnabled; fetch('/report?' + new URLSearchParams({ pdfViewerEnabled: String(navigator.pdfViewerEnabled), maxTouchPoints: String(navigator.maxTouchPoints), ua: navigator.userAgent }))")
    }
    if (url.pathname === '/report') {
      console.log(`REPORT ${JSON.stringify(Object.fromEntries(url.searchParams))}`)
      return send(res, 204, {}, '')
    }
    const file = url.pathname.match(/^\/file\/([ABM])\.pdf$/)
    if (file) {
      const pdf = file[1] === 'M' ? pages : hola
      // As the app: viewed only when framed, a download when opened in a tab.
      const view = url.searchParams.has('view') && dest !== 'document'
      const headers = {
        'Content-Type': view ? 'application/pdf' : 'application/octet-stream',
        'Content-Disposition': `${view ? 'inline' : 'attachment'}; filename="hola.pdf"`,
        Vary: 'Sec-Fetch-Dest',
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'private, max-age=3600',
        ...(view ? { 'Content-Security-Policy': cases[file[1]], 'X-Frame-Options': 'SAMEORIGIN' } : { 'Content-Security-Policy': "default-src 'none'; sandbox" }),
      }
      const m = typeof req.headers.range === 'string' && req.headers.range.match(/^bytes=(\d*)-(\d*)$/)
      if (m && (m[1] || m[2])) {
        const start = m[1] ? Number(m[1]) : Math.max(0, pdf.length - Number(m[2]))
        const end = m[1] && m[2] ? Math.min(Number(m[2]), pdf.length - 1) : pdf.length - 1
        if (start > end || start >= pdf.length) return send(res, 416, { ...headers, 'Content-Range': `bytes */${pdf.length}` }, '')
        return send(res, 206, { ...headers, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${pdf.length}` }, pdf.subarray(start, end + 1))
      }
      return send(res, 200, { ...headers, 'Content-Length': String(pdf.length) }, pdf)
    }
    send(res, 404, { 'Content-Type': 'text/plain' }, 'Not found')
  })
  .listen(port, () => console.log(`probe server on ${origin}`))
