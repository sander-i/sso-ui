import { connect } from '../pages/cdp.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'

/**
 * M1 Keystone 视觉基线：6 页 × {light,dark} × {1280×900, 375×812}，皮肤固定 default。
 *
 * 用法：
 *   node tests/keystone/shots.mjs
 *   OUT=docs/reports/assets/M1-keystone/before node tests/keystone/shots.mjs
 *   BASE=http://127.0.0.1:8688 OUT=/tmp/x node tests/keystone/shots.mjs
 *
 * 产物：<OUT>/<page>-<base>-<w>.png，共 24 张。
 *
 * 皮肤固定 default：皮肤是项目层能力，M1 改造不得触碰，因此基线只覆盖 light/dark 两个 base。
 * 依赖已在 9333 端口运行的 Chrome（CDP），脚本不会自行拉起浏览器。
 */
const BASE = process.env.BASE || 'http://127.0.0.1:8688'
const OUT = process.env.OUT || 'docs/reports/assets/M1-keystone/before'

// 溯源：截图对应哪份代码与哪套服务组合，写进日志便于事后比对 before/after。
let gitHead = 'unknown'
try {
  gitHead = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || 'unknown'
} catch {
  gitHead = 'unknown'
}
console.log(`provenance: BASE=${BASE} VITE_MOCK_API=${process.env.VITE_MOCK_API || '(unset)'} HEAD=${gitHead}`)

// connect() 不暴露底层 WebSocket，而它开着就会让事件循环常驻；捕获后在收尾处 close，
// 才能靠 exitCode 让进程自然退出（process.exit() 在 Windows 管道重定向下可能截断 stdout）。
const NativeWebSocket = globalThis.WebSocket
let cdpSocket = null
globalThis.WebSocket = class extends NativeWebSocket {
  constructor(...args) {
    super(...args)
    cdpSocket = this
  }
}
const { send, evalJs, goto, handlers } = await connect()
globalThis.WebSocket = NativeWebSocket
fs.mkdirSync(OUT, { recursive: true })

// 与 tests/pages/shots-matrix.mjs 完全一致的 stub 数据与路由，保证基线与 T9 可横向对比。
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
const SKIN = 'default'
const BASES = ['light', 'dark']
const SIZES = [{ w: 1280, h: 900, mobile: false }, { w: 375, h: 812, mobile: true }]

const failures = []
let count = 0

// 逐页截图前先落到同源页面（/login），写 localStorage 后整页导航 —— themeStore 在模块初始化时
// 读取 sso-theme，只有整页导航才会重新求值。
for (const size of SIZES) {
  for (const base of BASES) {
    for (const page of PAGES) {
      await goto(BASE + '/login', { settle: 500 })
      await evalJs(`localStorage.setItem('sso-theme', JSON.stringify({ mode: 'manual', skin: ${JSON.stringify(SKIN)}, base: ${JSON.stringify(base)} }))`)
      await send('Emulation.setDeviceMetricsOverride', { width: size.w, height: size.h, deviceScaleFactor: 1, mobile: size.mobile })
      verifyAuthed = page.name !== 'login' && page.name !== 'app-login'
      await goto(BASE + page.path, { settle: page.name === 'home' ? 2200 : 1100 })

      const st = await evalJs(`({
        theme: document.documentElement.dataset.theme,
        skin: document.documentElement.dataset.skin,
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
        innerW: window.innerWidth,
        scrollH: document.documentElement.scrollHeight,
        clientH: document.documentElement.clientHeight,
        textLen: document.body.innerText.length,
      })`)
      // 横向溢出用 scrollWidth <= clientWidth 判定：innerWidth 含经典滚动条宽度，scrollWidth 不含，
      // 拿两者比较会让「有纵向滚动条」的页面假失败。滚动条宽度由内层元素承担时 clientWidth 更可信。
      if (st.theme !== base || st.skin !== 'default' || st.scrollW > st.clientW || st.textLen <= 5) {
        failures.push({ page: page.name, base, w: size.w, st })
      }
      const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
      const file = path.join(OUT, `${page.name}-${base}-${size.w}.png`)
      fs.writeFileSync(file, Buffer.from(shot.result.data, 'base64'))
      count++
    }
  }
}

console.log(`captured ${count} screenshots`)
if (failures.length) {
  console.log('FAILURES', JSON.stringify(failures, null, 1))
  // 用 exitCode 而非 process.exit()：后者在 Windows 管道重定向下可能截断尚未 flush 的 stdout。
  process.exitCode = 1
} else {
  console.log('all pages: theme/skin applied, no horizontal overflow, content present')
  process.exitCode = 0
}
cdpSocket?.close()
