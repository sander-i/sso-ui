import { connect } from './cdp.mjs'
import fs from 'node:fs'

/**
 * T9 截图矩阵：6 页 × {light,dark} × 4 皮肤 × {1280,375}。
 *
 * 页面：/login、/app/login、/、/oauth/consent、/unauthorized、/404
 * 产物：docs/reports/assets/T9/<page>-<base>-<skin>-<w>.png
 */
const BASE = process.env.BASE || 'http://127.0.0.1:8690'
const OUT = 'docs/reports/assets/T9'
const { send, evalJs, goto, handlers } = await connect()
fs.mkdirSync(OUT, { recursive: true })

const overview = { activeUsers: 120, newUsers: 8, loginCount: 340, loginFailCount: 3, onlineUsers: 12, onlinePeak: 30, avgSessionSeconds: 1800 }
const trend = Array.from({ length: 7 }, (_, i) => ({
  date: `2026-10-${String(14 + i).padStart(2, '0')}`, loginCount: 20 + i, loginFailCount: i % 3, newUsers: 2 + i, activeUsers: 30 + i,
}))
const duration = trend.map(r => ({ date: r.date, avgSessionSeconds: 1500 + r.loginCount, sessionCount: 10 + r.loginCount }))

let verifyAuthed = true
handlers.add(async m => {
  if (m.method !== 'Fetch.requestPaused') return
  const { requestId, request } = m.params
  const url = request.url
  const reply = body => send('Fetch.fulfillRequest', {
    requestId, responseCode: 200,
    responseHeaders: [{ name: 'content-type', value: 'application/json' }, { name: 'access-control-allow-origin', value: '*' }],
    body: Buffer.from(JSON.stringify(body)).toString('base64'),
  })
  if (url.includes('/am/api/v1/internal/dashboard/overview')) return reply({ success: true, code: '0', data: overview })
  if (url.includes('/dashboard/login-trend')) return reply({ success: true, code: '0', data: trend })
  if (url.includes('/dashboard/user-growth')) return reply({ success: true, code: '0', data: trend })
  if (url.includes('/dashboard/session-duration')) return reply({ success: true, code: '0', data: duration })
  if (url.includes('/am/api/v1/internal/dashboard/')) return reply({ success: true, code: '0', data: [] })
  // 登录页/移动端登录页需要“未登录”才会停留在本页；其余页面需要已登录才不被 watchdog 踢走
  if (url.includes('/sso/kisso/token/verify')) {
    return reply({ success: true, data: verifyAuthed ? 'session-token' : null })
  }
  await send('Fetch.continueRequest', { requestId })
})
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })

const PAGES = [
  { name: 'login', path: '/login' },
  { name: 'app-login', path: '/app/login' },
  { name: 'home', path: '/' },
  { name: 'consent', path: '/oauth/consent?client_id=demo&platform_name=测试平台' },
  { name: 'unauthorized', path: '/unauthorized' },
  { name: 'not-found', path: '/404' },
]
const SKINS = ['default', 'national-day', 'mid-autumn', 'spring-festival']
const BASES = ['light', 'dark']
const SIZES = [{ w: 1280, h: 900, mobile: false }, { w: 375, h: 812, mobile: true }]

const failures = []
let count = 0

for (const size of SIZES) {
  for (const base of BASES) {
    for (const skin of SKINS) {
      for (const page of PAGES) {
        await goto(BASE + '/login', { settle: 500 })
        await evalJs(`localStorage.setItem('sso-theme', JSON.stringify({ mode: 'manual', skin: ${JSON.stringify(skin)}, base: ${JSON.stringify(base)} }))`)
        await send('Emulation.setDeviceMetricsOverride', { width: size.w, height: size.h, deviceScaleFactor: 1, mobile: size.mobile })
        verifyAuthed = page.name !== 'login' && page.name !== 'app-login'
        await goto(BASE + page.path, { settle: page.name === 'home' ? 2200 : 1100 })

        const st = await evalJs(`({
          theme: document.documentElement.dataset.theme,
          skin: document.documentElement.dataset.skin,
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
          textLen: document.body.innerText.length,
        })`)
        if (st.theme !== base || st.skin !== skin || st.scrollW !== st.innerW || st.textLen < 5) {
          failures.push({ page: page.name, base, skin, w: size.w, st })
        }
        const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
        const file = `${OUT}/${page.name}-${base}-${skin}-${size.w}.png`
        fs.writeFileSync(file, Buffer.from(shot.result.data, 'base64'))
        count++
      }
    }
  }
}

console.log(`captured ${count} screenshots`)
if (failures.length) {
  console.log('FAILURES', JSON.stringify(failures, null, 1))
  process.exit(1)
}
console.log('all pages: theme/skin applied, no horizontal overflow')
process.exit(0)
