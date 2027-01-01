import { connect, THEME_STORE_URL } from './cdp.mjs'

/**
 * 图表皮肤响应：切换 data-skin 后，ECharts 必须重绘（颜色随皮肤令牌变化）。
 * 历史缺陷：EChart 监听 `theme-changed` 事件，但全项目无人派发该事件，
 * 导致切主题/皮肤图表不变色。现改为订阅 themeStore.resolved。
 */
const BASE = process.env.BASE || 'http://127.0.0.1:8690'
const { send, evalJs, goto, handlers } = await connect()

let pass = 0, fail = 0
const check = (n, a, e) => {
  const A = JSON.stringify(a), E = JSON.stringify(e)
  if (A === E) { pass++; console.log('PASS', n) } else { fail++; console.log('FAIL', n, '| got', A, '| want', E) }
}

const overview = { activeUsers: 120, newUsers: 8, loginCount: 340, loginFailCount: 3, onlineUsers: 12, onlinePeak: 30, avgSessionSeconds: 1800 }
const trend = Array.from({ length: 7 }, (_, i) => ({
  date: `2026-10-${String(14 + i).padStart(2, '0')}`, loginCount: 20 + i, loginFailCount: i % 3, newUsers: 2 + i, activeUsers: 30 + i,
}))
const duration = trend.map(r => ({ date: r.date, avgSessionSeconds: 1500 + r.loginCount, sessionCount: 10 + r.loginCount }))

handlers.add(async m => {
  if (m.method !== 'Fetch.requestPaused') return
  const { requestId, request } = m.params
  const url = request.url
  const reply = body => send('Fetch.fulfillRequest', {
    requestId, responseCode: 200,
    responseHeaders: [{ name: 'content-type', value: 'application/json' }, { name: 'access-control-allow-origin', value: '*' }],
    body: Buffer.from(JSON.stringify(body)).toString('base64'),
  })
  if (url.includes('/dashboard/overview')) return reply({ success: true, code: '0', data: overview })
  if (url.includes('/dashboard/login-trend')) return reply({ success: true, code: '0', data: trend })
  if (url.includes('/dashboard/user-growth')) return reply({ success: true, code: '0', data: trend })
  if (url.includes('/dashboard/session-duration')) return reply({ success: true, code: '0', data: duration })
  if (url.includes('/dashboard/online')) return reply({ success: true, code: '0', data: [] })
  if (url.includes('/dashboard/nav')) return reply({ success: true, code: '0', data: [] })
  if (url.includes('/kisso/token/verify')) return reply({ success: true, data: 'session-token' })
  await send('Fetch.continueRequest', { requestId })
})
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })

await goto(BASE + '/', { settle: 2200 })

const sample = (skin, base) => `(async () => {
  const store = await import(${THEME_STORE_URL})
  store.setMode('manual')
  store.setSkin(${JSON.stringify(skin)}, ${JSON.stringify(base)})
  await new Promise(r => setTimeout(r, 1000))
  const tab = [...document.querySelectorAll('.el-tabs__item')].find(t => t.textContent.includes('概览'))
  if (tab) tab.click()
  await new Promise(r => setTimeout(r, 1100))
  const canvases = [...document.querySelectorAll('canvas')]
  const sig = canvases.map(c => {
    try {
      const ctx = c.getContext('2d')
      const d = ctx.getImageData(0, 0, c.width, c.height).data
      let sum = 0, n = 0
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] > 0) { sum += (d[i] << 16) + (d[i + 1] << 8) + d[i + 2]; n++ }
      }
      return n ? Math.round(sum / n) : -1
    } catch { return -1 }
  })
  return { skin: document.documentElement.dataset.skin, theme: document.documentElement.dataset.theme, sig }
})()`

const a = await evalJs(sample('default', 'light'))
const b = await evalJs(sample('national-day', 'light'))
const c = await evalJs(sample('spring-festival', 'light'))
console.log('default/light      ', JSON.stringify(a))
console.log('national-day/light ', JSON.stringify(b))
console.log('spring-festival/lt ', JSON.stringify(c))

check('默认皮肤已渲染', a.sig.every(s => s > 0), true)
check('切到国庆皮肤', b.skin, 'national-day')
check('国庆皮肤图表重绘', JSON.stringify(a.sig) !== JSON.stringify(b.sig), true)
check('切到春节皮肤', c.skin, 'spring-festival')
check('春节皮肤图表重绘', JSON.stringify(b.sig) !== JSON.stringify(c.sig), true)

console.log('\n' + pass + ' passed, ' + fail + ' failed')
process.exit(fail ? 1 : 0)
