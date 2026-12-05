// Drives Safari on macOS through safaridriver (WebDriver) and saves a screenshot of each case.
import fs from 'node:fs'

const driver = 'http://localhost:4444'
const out = process.argv[2]
const call = async (method, path, body) => {
  const res = await fetch(driver + path, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  const json = await res.json()
  if (!res.ok) throw new Error(`${method} ${path}: ${JSON.stringify(json)}`)
  return json.value
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const { sessionId, capabilities } = await call('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari' } } })
console.log('Safari', capabilities.browserVersion, capabilities.platformName)
try {
  await call('POST', `/session/${sessionId}/window/rect`, { width: 1280, height: 900 }).catch((e) => console.log('resize skipped:', e.message))
  for (const name of ['info', 'A', 'B']) {
    await call('POST', `/session/${sessionId}/url`, { url: `http://localhost:8080/${name}.html` })
    await sleep(6000)
    const facts = await call('POST', `/session/${sessionId}/execute/sync`, {
      script: 'const f = document.querySelector("iframe"); return { title: document.title, ua: navigator.userAgent, pdfViewerEnabled: navigator.pdfViewerEnabled, frame: f ? { w: f.clientWidth, h: f.clientHeight } : null }',
      args: [],
    })
    console.log(name, JSON.stringify(facts))
    fs.writeFileSync(`${out}/macos-${name}.png`, Buffer.from(await call('GET', `/session/${sessionId}/screenshot`), 'base64'))
  }
} finally {
  await call('DELETE', `/session/${sessionId}`)
}
