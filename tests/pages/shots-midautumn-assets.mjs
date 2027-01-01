import { connect } from './cdp.mjs'
import fs from 'node:fs'

/** 重拍中秋视觉回归资产（docs/reports/assets/holiday-redesign/）
 *  桌面 1280×900 @1x 浅/深，移动 375×812 @2x = 750×1624 */
const BASE = process.env.BASE || 'http://127.0.0.1:8690'
const OUT = 'docs/reports/assets/holiday-redesign'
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

const SHOTS = [
  { file: 'login-mid-autumn-light.png', base: 'light', width: 1280, height: 900, dpr: 1, mobile: false },
  { file: 'login-mid-autumn-dark.png', base: 'dark', width: 1280, height: 900, dpr: 1, mobile: false },
  { file: 'mobile-mid-autumn.png', base: 'light', width: 375, height: 812, dpr: 2, mobile: true },
]

for (const cfg of SHOTS) {
  await goto(BASE + '/login', { settle: 500 })
  await evalJs(`localStorage.setItem('sso-theme', JSON.stringify({ mode: 'manual', skin: 'mid-autumn', base: ${JSON.stringify(cfg.base)} }))`)
  await send('Emulation.setDeviceMetricsOverride', { width: cfg.width, height: cfg.height, deviceScaleFactor: cfg.dpr, mobile: cfg.mobile })
  await goto(BASE + '/login', { settle: 1200 })
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  const file = `${OUT}/${cfg.file}`
  fs.writeFileSync(file, Buffer.from(shot.result.data, 'base64'))
  const st = await evalJs(`({ theme: document.documentElement.dataset.theme, skin: document.documentElement.dataset.skin, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth })`)
  console.log(file, JSON.stringify(st))
}
process.exit(0)
