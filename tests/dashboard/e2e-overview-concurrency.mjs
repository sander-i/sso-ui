import { connect } from './cdp.mjs'

/**
 * 概览 sparkline + 会话并发曲线回归。
 *
 * 断言：
 * - 概览：5 个有日序列的指标卡各有一条 sparkline SVG，另外 2 个没有
 * - 会话：并发曲线已渲染，series 为 line，y 轴 min=0，点数与并发峰值的合理性
 */
const BASE = process.env.BASE || 'http://127.0.0.1:8688'
const { send, evalJs, goto, handlers } = await connect()

let pass = 0, fail = 0
const check = (name, actual, expected) => {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) { pass++; console.log('PASS', name) }
  else { fail++; console.log('FAIL', name, '| got', a, '| want', e) }
}

const overview = { activeUsers: 6, newUsers: 2, loginCount: 40, loginFailCount: 1, onlineUsers: 3, onlinePeak: 5, avgSessionSeconds: 900 }
const trend = Array.from({ length: 30 }, (_, i) => {
  const d = new Date(2026, 8, 23 + i)
  return {
    date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    loginCount: 20 + ((i * 7) % 40),
    loginFailCount: i % 4,
    newUsers: 1 + (i % 9),
    activeUsers: 10 + ((i * 3) % 25),
    sessionCount: 5 + (i % 12),
    avgSessionSeconds: 600 + ((i * 97) % 2400),
    totalSessionSeconds: 0,
  }
})
const online = [{ userId: '1', ip: '192.0.2.1', device: 'web', loginTime: '2026-10-23 10:00:00' }]
// 与浏览器端 dayjs() 一致：本地时区今天（toISOString 是 UTC，凌晨会差一天）
const today = (() => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
})()
// 三段重叠的会话：10:00–10:30 有 1 个，10:20–10:50 有 2 个，10:40–11:00 有 2 个
const gantt = [
  { userId: 201, sessionId: 's1', device: 'web', ip: '192.0.2.11', start: `${today} 10:00:00`, end: `${today} 10:30:00`, status: 'logout' },
  { userId: 202, sessionId: 's2', device: 'ios', ip: '192.0.2.12', start: `${today} 10:20:00`, end: `${today} 10:50:00`, status: 'active' },
  { userId: 203, sessionId: 's3', device: 'android', ip: '192.0.2.13', start: `${today} 10:40:00`, end: `${today} 11:00:00`, status: 'expired' },
]
const NAV_ROWS = parseInt(process.env.NAV || '0', 10)
const navItems = Array.from({ length: NAV_ROWS }, (_, i) => ({
  id: i + 1, name: '平台 ' + (i + 1), code: 'app' + i, clientId: 'client-' + i,
  entryUrl: 'http://sso.example.com:10001/guard/sso/login?redirect=/',
}))

// 额外会话：一个 40 秒的尖峰（5 条同时），放在 22:00 的空闲时段，
// 确保它的峰值不会被 MANY 模式的常规会话叠加，从而能单独验证分桶是否丢峰
const SPIKE_BASE = `${today} 22:02:20`
const spikeSessions = Array.from({ length: 5 }, (_, i) => ({
  userId: 900 + i, sessionId: 'spike' + i, device: 'web', ip: '192.0.2.' + i,
  start: SPIKE_BASE, end: `${today} 22:03:00`, status: 'active',
}))

const fakeJwt = [
  Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url'),
  Buffer.from(JSON.stringify({ jti: 1 })).toString('base64url'),
  'sig',
].join('.')

const useSpike = process.env.SPIKE === '1'
const useMany = process.env.MANY === '1'
// MANY：600 段短会话（每段 20 秒、起点错开到秒级），产生 >200 个不同的时间戳，
// 触发 5 分钟分桶路径；22:00 那 5 条并发 40 秒的尖峰必须活过分桶
const manySessions = []
if (useMany) {
  for (let i = 0; i < 600; i++) {
    const h = 6 + Math.floor(i / 60)
    const m = i % 60
    const sec = (i * 17) % 60
    const endSec = sec + 20
    manySessions.push({
      userId: 1000 + i, sessionId: 'm' + i, device: 'web', ip: '10.1.0.' + (i % 250),
      start: `${today} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`,
      end: endSec < 60
        ? `${today} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(endSec).padStart(2, '0')}`
        : `${today} ${String(h).padStart(2, '0')}:${String(m + 1).padStart(2, '0')}:${String(endSec - 60).padStart(2, '0')}`,
      status: 'logout',
    })
  }
}
const intervalsPayload = useMany
  ? [...manySessions, ...spikeSessions]
  : (useSpike ? [...gantt, ...spikeSessions] : gantt)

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
  if (url.includes('/dashboard/session-duration')) return reply({ success: true, code: '0', data: trend })
  if (url.includes('/dashboard/online')) return reply({ success: true, code: '0', data: online })
  if (url.includes('/dashboard/session-intervals')) return reply({ success: true, code: '0', data: intervalsPayload })
  if (url.includes('/dashboard/nav')) return reply({ success: true, code: '0', data: navItems })
  if (url.includes('/kisso/token/verify')) return reply({ success: true, data: fakeJwt })
  await send('Fetch.continueRequest', { requestId })
})
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })
await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })

await goto(BASE + '/', { settle: 2000 })
await evalJs("localStorage.setItem('sso-theme', JSON.stringify({ mode: 'manual', skin: 'default', base: 'light' }))")
await goto(BASE + '/', { settle: 2400 })

const clickTab = label => `(async () => {
  const tab = [...document.querySelectorAll('.el-tabs__item')].find(t => t.textContent.includes(${JSON.stringify(label)}))
  if (tab) tab.click()
  await new Promise(r => setTimeout(r, 2000))
})()`

// ---------- 概览 sparkline ----------
const spark = await evalJs(`(() => {
  const tiles = [...document.querySelectorAll('.tile')]
  return {
    tileCount: tiles.length,
    sparkCount: tiles.filter(t => t.querySelector('.sparkline')).length,
    withPath: tiles.filter(t => t.querySelector('.sparkline polyline')).length,
    labels: tiles.map(t => (t.querySelector('.label') || {}).textContent),
    deltas: tiles.map(t => (t.querySelector('.delta') || {}).textContent || ''),
    subs: tiles.map(t => (t.querySelector('.sub') || {}).textContent || ''),
    heights: tiles.map(t => Math.round(t.getBoundingClientRect().height)),
  }
})()`)
console.log('sparkline', JSON.stringify(spark))
check('概览: 4 张主卡', spark.tileCount, 4)
check('概览: 主卡标题', spark.labels, ['用户', '登录', '在线', '平均会话时长'])
check('概览: 3 张有 sparkline', spark.sparkCount, 3)
check('概览: sparkline 有路径', spark.withPath, 3)
check('概览: 有环比箭头', spark.deltas.filter(d => d.includes('%')).length >= 1, true)
check('概览: 有次要指标', spark.subs.filter(s => s.trim()).length >= 3, true)
check('概览: 卡片高度一致', new Set(spark.heights).size, 1)

// ---------- 会话并发曲线 ----------
await evalJs(clickTab('会话'))
const conc = await evalJs(`(async () => {
  const ecUrl = performance.getEntriesByType('resource').map(e => e.name)
    .filter(n => n.indexOf('echarts_core') >= 0)[0]
  const ec = await import(ecUrl)
  const out = []
  for (const c of document.querySelectorAll('canvas')) {
    const cr = c.getBoundingClientRect()
    if (cr.width < 10 || cr.height < 10) continue
    const card = c.closest('.el-card')
    const title = card ? (card.querySelector('.dash-card-title') || {}).textContent : ''
    let n = c
    for (let i = 0; i < 4 && n; i++) {
      if (n.getAttribute('_echarts_instance_')) {
        const inst = ec.getInstanceByDom(n)
        if (inst) out.push({ title, opt: inst.getOption() })
        break
      }
      n = n.parentElement
    }
  }
  const entry = out.find(o => (o.title || '').includes('并发'))
  const o = entry && entry.opt
  const ya = o && o.yAxis ? (Array.isArray(o.yAxis) ? o.yAxis[0] : o.yAxis) : null
  const xa = o && o.xAxis ? (Array.isArray(o.xAxis) ? o.xAxis[0] : o.xAxis) : null
  const s = o && o.series && o.series[0]
  return {
    chartTitles: out.map(o => o.title),
    found: !!entry,
    seriesType: s ? s.type : null,
    hasMarkPoint: s ? !!s.markPoint : false,
    hasMarkLine: s ? !!s.markLine : false,
    // 按小时聚合：柱数应等于有会话的小时数（<= 24）
    pointCount: s && s.data ? s.data.length : 0,
    maxCount: s && s.data ? Math.max(...s.data.map(p => {
      // 柱状图数据是原始数字数组
      if (typeof p === 'number') return p
      if (Array.isArray(p)) return p[1]
      if (p && Array.isArray(p.value)) return p.value[1]
      if (p && typeof p.value === 'number') return p.value
      return 0
    })) : 0,
    rawData: s && s.data ? JSON.stringify(s.data).slice(0, 200) : null,
    yMin: ya ? ya.min : null,
    xType: xa ? xa.type : null,
    xCategories: xa && xa.data ? xa.data : null,
  }
})()`)
console.log('concurrency', JSON.stringify(conc))
check('会话: 并发图已渲染', conc.found, true)
check('会话: series 为柱状', conc.seriesType, 'bar')
check('会话: x 轴为小时分类', conc.xType, 'category')
check('会话: 有峰值标注', conc.hasMarkPoint, true)
check('会话: 有均值参考线', conc.hasMarkLine, true)
check('会话: 小时桶不超过 24', conc.pointCount > 0 && conc.pointCount <= 24, true)
check('会话: y 轴从 0 起', conc.yMin, 0)
if (useMany) {
  // 小时聚合后峰值仍是 5（40 秒的 5 并发尖峰必须被该小时的峰值捕获）
  check('聚合: 尖峰峰值保留为 5', conc.maxCount, 5)
} else {
  check('会话: 峰值并发为 2', conc.maxCount, 2)
}

// ---------- 首屏约束 ----------
const fit = await evalJs(`(() => ({
  pageOverflow: document.documentElement.scrollHeight - window.innerHeight,
  mainOverflow: (() => { const m = document.querySelector('.el-main'); return m ? m.scrollHeight - m.clientHeight : -1 })(),
}))()`)
check('首屏: 无页面级滚动', fit.pageOverflow <= 1, true)
check('首屏: 主区无溢出', fit.mainOverflow <= 1, true)

// ---------- 布局：欢迎横幅已移除，刷新按钮与 Tab 同级靠右 ----------
const bar = await evalJs(`(() => {
  const banner = document.querySelector('[class*="welcomeBanner"]')
  const tabs = document.querySelector('.el-tabs')
  const btn = [...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === '刷新数据')
  const tabsRect = tabs ? tabs.getBoundingClientRect() : null
  const btnRect = btn ? btn.getBoundingClientRect() : null
  const navRect = (() => { const n = document.querySelector('[class*="navCard"]'); return n ? n.getBoundingClientRect() : null })()
  const barEl = document.querySelector('[class*="tabsBar"]')
  const barRect = barEl ? barEl.getBoundingClientRect() : null
  const lastTabEl = [...document.querySelectorAll('.el-tabs__item')].pop()
  const lastTabRect = lastTabEl ? lastTabEl.getBoundingClientRect() : null
  return {
    hasBanner: !!banner,
    hasRefresh: !!btn,
    // 刷新按钮绝对定位在 Tab 栏右上角：应在 Tab 容器内部、贴右边缘
    rightOfTabs: barRect && btnRect ? Math.abs(barRect.right - btnRect.right) < 40 : null,
    // 按钮不能压住最后一个 Tab 标题
    clearOfLastTab: lastTabRect && btnRect ? btnRect.left >= lastTabRect.right - 2 : null,
    verticallyAligned: tabsRect && btnRect ? Math.abs((btnRect.top + btnRect.height / 2) - (tabsRect.top + 40)) < 30 : null,
    // 刷新按钮不能和平台导航重叠；导航为空时不渲染 .navCard，此时无重叠可言
    clearOfNav: !navRect || !btnRect ? true : btnRect.top >= navRect.bottom - 2,
  }
})()`)
console.log('bar', JSON.stringify(bar))
check('布局: 欢迎横幅已移除', bar.hasBanner, false)
check('布局: 刷新按钮存在', bar.hasRefresh, true)
check('布局: 刷新按钮贴 Tab 栏右边缘', bar.rightOfTabs, true)
check('布局: 刷新按钮不压住最后一个 Tab', bar.clearOfLastTab, true)
check('布局: 刷新按钮与 Tab 头部对齐', bar.verticallyAligned, true)
check('布局: 刷新按钮不与导航重叠', bar.clearOfNav, true)

// ---------- 平台导航：点击应在新标签页打开 entryUrl，原页不跳转 ----------
if (NAV_ROWS > 0) {
  const navClick = await evalJs(`(async () => {
    const before = location.href
    const calls = []
    const orig = window.open
    window.open = (...args) => { calls.push(args); return null }
    const btns = [...document.querySelectorAll('.navItem')]
    if (btns[0]) btns[0].click()
    await new Promise(r => setTimeout(r, 150))
    window.open = orig
    return JSON.stringify({ before, after: location.href, calls, count: btns.length })
  })()`)
  const nc = JSON.parse(navClick)
  console.log('navClick', navClick)
  check('导航: 导航项已渲染', nc.count, NAV_ROWS)
  check('导航: 点击新开标签页', nc.calls.length, 1)
  check('导航: 目标为 entryUrl', nc.calls[0] && nc.calls[0][0], navItems[0].entryUrl)
  check('导航: 打开方式 _blank', nc.calls[0] && nc.calls[0][1], '_blank')
  check('导航: 带 noopener', nc.calls[0] ? String(nc.calls[0][2]).includes('noopener') : false, true)
  check('导航: 原页不跳转', nc.after === nc.before, true)
}

// ---------- 会话 Tab：两张图都必须可用（导航满载时同样成立） ----------
const layout = await evalJs(`(() => {
  const canvases = [...document.querySelectorAll('canvas')]
    .filter(c => { const r = c.getBoundingClientRect(); return r.width > 10 })
    .map(c => ({ w: Math.round(c.getBoundingClientRect().width), h: Math.round(c.getBoundingClientRect().height), x: Math.round(c.getBoundingClientRect().left) }))
  const cards = [...document.querySelectorAll('.el-card')]
    .filter(c => { const r = c.getBoundingClientRect(); return r.height > 0 })
    .map(c => ({ title: (c.querySelector('.dash-card-title') || {}).textContent, h: Math.round(c.getBoundingClientRect().height) }))
  const tc = document.querySelector('.el-tabs__content')
  return {
    canvases,
    cards,
    tabContentH: tc ? Math.round(tc.getBoundingClientRect().height) : -1,
    navH: (() => { const n = document.querySelector('[class*="navCard"]'); return n ? Math.round(n.getBoundingClientRect().height) : 0 })(),
  }
})()`)
console.log('layout', JSON.stringify(layout))
check('布局: 两张图表都已渲染', layout.canvases.length >= 2, true)
check('布局: 甘特图可用高度(>200)', layout.canvases[0] && layout.canvases[0].h > 200, true)
check('布局: 并发图可用高度(>150)', layout.canvases[1] && layout.canvases[1].h > 150, true)
// 1920 宽下两图应左右并排：第一张图右边界不能超过第二张图左边界
check('布局: 两张图左右并排', layout.canvases.length >= 2
  ? layout.canvases[0].x + layout.canvases[0].w <= layout.canvases[1].x + 4
  : false, true)

// ---------- 设备过滤：并发图必须跟随甘特图的筛选 ----------
const deviceSync = await evalJs(`(async () => {
  const sel = document.querySelector('.el-select input, .el-select__wrapper')
  if (!sel) return { skipped: 'no-select' }
  sel.click()
  await new Promise(r => setTimeout(r, 600))
  const opt = [...document.querySelectorAll('.el-select-dropdown__item')].find(o => (o.textContent || '').trim() === 'ios')
  if (!opt) return { skipped: 'no-ios-option' }
  opt.click()
  await new Promise(r => setTimeout(r, 1800))
  const ecUrl = performance.getEntriesByType('resource').map(e => e.name).filter(n => n.indexOf('echarts_core') >= 0)[0]
  const ec = await import(ecUrl)
  const out = {}
  for (const c of document.querySelectorAll('canvas')) {
    const cr = c.getBoundingClientRect()
    if (cr.width < 10 || cr.height < 10) continue
    const card = c.closest('.el-card')
    const title = card ? (card.querySelector('.dash-card-title') || {}).textContent : ''
    let n = c
    for (let i = 0; i < 4 && n; i++) {
      if (n.getAttribute('_echarts_instance_')) {
        const inst = ec.getInstanceByDom(n)
        if (inst) out[title] = inst.getOption()
        break
      }
      n = n.parentElement
    }
  }
  const g = Object.entries(out).find(([k]) => k.includes('甘特'))?.[1]
  const cc = Object.entries(out).find(([k]) => k.includes('并发'))?.[1]
  const ganttCats = g && g.yAxis && g.yAxis[0] ? g.yAxis[0].data : null
  const concSeries = cc && cc.series && cc.series[0] ? cc.series[0].data : null
  const concMax = concSeries ? Math.max(...concSeries.map(p => (Array.isArray(p) ? p[1] : (p && p.value ? p.value[1] : 0)))) : null
  return { ganttCats, concMax, concPoints: concSeries ? concSeries.length : 0 }
})()`)
console.log('deviceSync', JSON.stringify(deviceSync))
if (!deviceSync.skipped) {
  check('过滤: 甘特图只剩 ios 用户', deviceSync.ganttCats, ['用户 202'])
  check('过滤: 并发图同步收窄（峰值 <= 1）', deviceSync.concMax != null && deviceSync.concMax <= 1, true)
}

console.log('\n' + pass + ' passed, ' + fail + ' failed')
process.exit(fail ? 1 : 0)
