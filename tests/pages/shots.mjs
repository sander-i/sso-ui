import { connect } from './cdp.mjs'
import fs from 'node:fs'

/** T8 页面截图：401 / 404 / consent × light / dark × 1280 / 375 */
const BASE = process.env.BASE || 'http://127.0.0.1:8690'
const OUT = 'docs/reports/assets/T8'
const { send, evalJs, goto, handlers } = await connect()
fs.mkdirSync(OUT, { recursive: true })

handlers.add(async m => {
  if (m.method !== 'Fetch.requestPaused') return
  const { requestId, request } = m.params
  if (request.url.includes('/kisso/token/verify')) {
    await send('Fetch.fulfillRequest', {
      requestId, responseCode: 200,
      responseHeaders: [{ name: 'content-type', value: 'application/json' }],
      body: Buffer.from(JSON.stringify({ success: true, data: 'tok' })).toString('base64'),
    })
    return
  }
  await send('Fetch.continueRequest', { requestId })
})
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })

const PAGES = [
  { name: 'unauthorized', path: '/unauthorized' },
  { name: 'not-found', path: '/404' },
  { name: 'consent', path: '/oauth/consent?client_id=demo&platform_name=测试平台' },
]
const SIZES = [
  { name: '1280', width: 1280, height: 900, mobile: false },
  { name: '375', width: 375, height: 812, mobile: true },
]

for (const size of SIZES) {
  for (const base of ['light', 'dark']) {
    for (const page of PAGES) {
      await goto(BASE + '/login', { settle: 600 })
      await evalJs(`localStorage.setItem('sso-theme', JSON.stringify({ mode: 'manual', skin: 'default', base: ${JSON.stringify(base)} }))`)
      await send('Emulation.setDeviceMetricsOverride', { width: size.width, height: size.height, deviceScaleFactor: 1, mobile: size.mobile })
      await goto(BASE + page.path, { settle: 1200 })
      const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
      const file = `${OUT}/${page.name}-${size.name}-${base}.png`
      fs.writeFileSync(file, Buffer.from(shot.result.data, 'base64'))
      const st = await evalJs(`({
        theme: document.documentElement.dataset.theme,
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
        mainBg: (() => { const m = document.querySelector('main'); return m ? getComputedStyle(m).backgroundColor : '' })(),
      })`)
      console.log(file, JSON.stringify(st))
    }
  }
}
process.exit(0)
