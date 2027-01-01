import { connect, THEME_STORE_URL } from './cdp.mjs'

const BASE = process.env.BASE || 'http://127.0.0.1:8690'
const { send, evalJs, goto, handlers } = await connect()
let pass = 0, fail = 0
const check = (n, a, e) => {
  const A = JSON.stringify(a), E = JSON.stringify(e)
  if (A === E) { pass++; console.log('PASS', n) } else { fail++; console.log('FAIL', n, '| got', A, '| want', E) }
}

// stub 看板数据，让图表有内容
const overview = {
  activeUsers: 120, newUsers: 8, loginCount: 340, loginFailCount: 3,
  onlineUsers: 12, onlinePeak: 30, avgSessionSeconds: 1800,
}
const trend = Array.from({ length: 7 }, (_, i) => ({
  date: `2026-10-${String(14 + i).padStart(2, '0')}`, loginCount: 20 + i, loginFailCount: i % 3,
  newUsers: 2 + i, activeUsers: 30 + i,
}))
const duration = trend.map(r => ({ date: r.date, avgSessionSeconds: 1500 + r.loginCount, sessionCount: 10 + r.loginCount }))
const online = [{ userId: '1', ip: '203.0.113.10', device: 'web', loginTime: '2026-10-20 10:00' }]

handlers.add(async m => {
  if (m.method !== 'Fetch.requestPaused') return
  const { requestId, request } = m.params
  const url = request.url
  const reply = async (body) => send('Fetch.fulfillRequest', {
    requestId, responseCode: 200,
    responseHeaders: [{ name: 'content-type', value: 'application/json' }, { name: 'access-control-allow-origin', value: '*' }],
    body: Buffer.from(JSON.stringify(body)).toString('base64'),
  })
  if (url.includes('/dashboard/overview')) return reply({ success: true, code: '0', data: overview })
  if (url.includes('/dashboard/login-trend')) return reply({ success: true, code: '0', data: trend })
  if (url.includes('/dashboard/user-growth')) return reply({ success: true, code: '0', data: trend })
  if (url.includes('/dashboard/session-duration')) return reply({ success: true, code: '0', data: duration })
  if (url.includes('/dashboard/online')) return reply({ success: true, code: '0', data: online })
  if (url.includes('/dashboard/nav')) return reply({ success: true, code: '0', data: [] })
  // 已登录：watchdog 要求 data 非 null，否则整页跳 /login
  if (url.includes('/kisso/token/verify')) return reply({ success: true, data: 'session-token' })
  await send('Fetch.continueRequest', { requestId })
})
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })

await goto(BASE + '/', { settle: 2000 })
await evalJs("localStorage.setItem('sso-theme', JSON.stringify({ mode: 'manual', skin: 'default', base: 'light' }))")
await goto(BASE + '/', { settle: 2500 })

// 切到概览 tab 让图表渲染
const state1 = await evalJs(`(async () => {
  const tabs = [...document.querySelectorAll('.el-tabs__item')].map(t => t.textContent.trim())
  const trendTab = [...document.querySelectorAll('.el-tabs__item')].find(t => t.textContent.includes('概览'))
  if (trendTab) trendTab.click()
  await new Promise(r => setTimeout(r, 1800))
  const canvases = [...document.querySelectorAll('canvas')]
  return {
    tabs,
    canvasCount: canvases.length,
    theme: document.documentElement.dataset.theme,
    skin: document.documentElement.dataset.skin,
    chartCardCount: document.querySelectorAll('.el-card').length,
    // 采样画布像素，判断是否有内容
    pixels: canvases.map(c => {
      try {
        const ctx = c.getContext('2d')
        const d = ctx.getImageData(0, 0, c.width, c.height).data
        let sum = 0, n = 0
        for (let i = 0; i < d.length; i += 4) { if (d[i+3] > 0) { sum += d[i] + d[i+1] + d[i+2]; n++ } }
        return n ? Math.round(sum / n) : -1
      } catch (e) { return -1 }
    }),
  }
})()`)
console.log('light', JSON.stringify(state1))
check('概览页有图表', state1.canvasCount >= 2, true)

// 切换到深色
const state2 = await evalJs(`(async () => {
  const m = await import(${THEME_STORE_URL})
  m.setBase('dark')
  await new Promise(r => setTimeout(r, 1200))
  const canvases = [...document.querySelectorAll('canvas')]
  return {
    theme: document.documentElement.dataset.theme,
    pixels: canvases.map(c => {
      try {
        const ctx = c.getContext('2d')
        const d = ctx.getImageData(0, 0, c.width, c.height).data
        let sum = 0
        for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i+1] + d[i+2]
        return Math.round(sum / (d.length / 4))
      } catch (e) { return -1 }
    }),
  }
})()`)
console.log('dark', JSON.stringify(state2))
check('切到深色', state2.theme, 'dark')
check('图表像素随主题变化', JSON.stringify(state1.pixels) !== JSON.stringify(state2.pixels), true)

console.log('\n' + pass + ' passed, ' + fail + ' failed')
process.exit(fail ? 1 : 0)
