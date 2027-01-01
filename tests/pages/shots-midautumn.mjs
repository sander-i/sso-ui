import { connect } from './cdp.mjs'
import fs from 'node:fs'

/** 中秋单皮肤截图：桌面浅/深 + 移动深，用于月亮样式迭代 */
const BASE = process.env.BASE || 'http://127.0.0.1:8690'
const OUT = process.env.OUT || '.tmp-holiday'
const TAG = process.env.TAG || 'mid-autumn'
const { send, evalJs, goto, handlers } = await connect()
fs.mkdirSync(OUT, { recursive: true })

handlers.add(async m => {
  if (m.method !== 'Fetch.requestPaused') return
  const { requestId, request } = m.params
  if (request.url.includes('/kisso/token/verify')) {
    await send('Fetch.fulfillRequest', {
      requestId, responseCode: 200,
      responseHeaders: [{ name: 'content-type', value: 'application/json' }],
      body: Buffer.from(JSON.stringify({ success: true, data: null })).toString('base64'),
    })
    return
  }
  await send('Fetch.continueRequest', { requestId })
})
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })

const SIZES = [
  { name: 'desktop', width: 1280, height: 900, mobile: false },
  { name: 'mobile', width: 375, height: 812, mobile: true },
]

for (const size of SIZES) {
  const bases = size.mobile ? ['light', 'dark'] : ['light', 'dark']
  for (const base of bases) {
    await goto(BASE + '/login', { settle: 500 })
    await evalJs(`localStorage.setItem('sso-theme', JSON.stringify({ mode: 'manual', skin: 'mid-autumn', base: ${JSON.stringify(base)} }))`)
    await send('Emulation.setDeviceMetricsOverride', { width: size.width, height: size.height, deviceScaleFactor: 1, mobile: size.mobile })
    const pages = size.mobile ? ['/login', '/app/login'] : ['/login']
    for (const path of pages) {
      await goto(BASE + path, { settle: 1200 })
      const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
      const file = `${OUT}/${TAG}-${size.name}-${path === '/login' ? 'login' : 'app-login'}-${base}.png`
      fs.writeFileSync(file, Buffer.from(shot.result.data, 'base64'))
      const st = await evalJs(`({ theme: document.documentElement.dataset.theme, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth })`)
      console.log(file, JSON.stringify(st))
    }
  }
}
process.exit(0)
