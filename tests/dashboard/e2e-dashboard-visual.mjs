import { connect } from './cdp.mjs'

/**
 * 会话 / 时长 / 在线用户 三个看板的视觉结构回归。
 *
 * 断言：
 * - 会话：custom series、胶囊条圆角、x 轴范围收窄到数据范围（非全天 24h）
 * - 时长：双 y 轴（左时长 / 右次数）、横向 category 时间轴、日期标签旋转防重叠
 * - 在线：设备列有图标、登录时间拆两行、IP 用等宽字体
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
const trend = Array.from({ length: 7 }, (_, i) => ({ date: `2026-10-0${i + 1}`, loginCount: i * 3, loginFailCount: 0, newUsers: i, activeUsers: i }))
const online = [
  { userId: '1', ip: '192.0.2.1', device: 'web', loginTime: '2026-10-22 10:00:00' },
  { userId: '2', ip: '192.0.2.2', device: 'ios', loginTime: '2026-10-22 11:30:00' },
  { userId: '3', ip: '192.0.2.3', device: 'android', loginTime: '2026-10-22 12:15:00' },
]
// 与浏览器端 dayjs() 一致：用本地时区的今天，不能用 toISOString()（那是 UTC，凌晨会差一天）
const today = (() => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
})()
// 会话只占 09:00–15:00，用来验证 x 轴是否收窄（不应是 00:00–24:00）
const gantt = [
  { userId: 201, sessionId: 's1', device: 'web', ip: '192.0.2.11', start: `${today} 09:00:00`, end: `${today} 10:30:00`, status: 'logout' },
  { userId: 202, sessionId: 's2', device: 'ios', ip: '192.0.2.12', start: `${today} 11:00:00`, end: `${today} 12:20:00`, status: 'active' },
  { userId: 203, sessionId: 's3', device: 'android', ip: '192.0.2.13', start: `${today} 13:40:00`, end: `${today} 15:00:00`, status: 'expired' },
]
const duration = Array.from({ length: 30 }, (_, i) => {
  const d = new Date(2026, 8, 23 + i)
  return {
    date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    avgSessionSeconds: 900 + ((i * 137) % 2400),
    sessionCount: 8 + ((i * 7) % 30),
    totalSessionSeconds: 0,
  }
})
const fakeJwt = [
  Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url'),
  Buffer.from(JSON.stringify({ jti: 1 })).toString('base64url'),
  'sig',
].join('.')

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
  if (url.includes('/dashboard/online')) return reply({ success: true, code: '0', data: online })
  if (url.includes('/dashboard/session-intervals')) return reply({ success: true, code: '0', data: gantt })
  if (url.includes('/dashboard/nav')) return reply({ success: true, code: '0', data: [] })
  if (url.includes('/kisso/token/verify')) return reply({ success: true, data: fakeJwt })
  await send('Fetch.continueRequest', { requestId })
})
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })
await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })

await goto(BASE + '/', { settle: 1800 })
await evalJs("localStorage.setItem('sso-theme', JSON.stringify({ mode: 'manual', skin: 'default', base: 'light' }))")
await goto(BASE + '/', { settle: 2200 })

// 取当前可见图表的 option（按可见尺寸过滤，避免拿到隐藏 Tab 的残留实例）
const readOption = `(async () => {
  const ecUrl = performance.getEntriesByType('resource').map(e => e.name)
    .filter(n => n.indexOf('echarts_core') >= 0)[0]
  const ec = await import(ecUrl)
  const out = []
  for (const c of document.querySelectorAll('canvas')) {
    const cr = c.getBoundingClientRect()
    if (cr.width < 10 || cr.height < 10) continue
    const card = c.closest('.el-card')
    if (card) {
      const cardRect = card.getBoundingClientRect()
      if (cardRect.height < 10) continue
    }
    let n = c
    for (let i = 0; i < 4 && n; i++) {
      if (n.getAttribute('_echarts_instance_')) {
        const inst = ec.getInstanceByDom(n)
        if (inst) out.push({ opt: inst.getOption(), cardTitle: card ? (card.querySelector('.dash-card-title') || {}).textContent : '' })
        break
      }
      n = n.parentElement
    }
  }
  return out
})()`

const clickTab = label => `(async () => {
  const tab = [...document.querySelectorAll('.el-tabs__item')].find(t => t.textContent.includes(${JSON.stringify(label)}))
  if (tab) tab.click()
  await new Promise(r => setTimeout(r, 1800))
})()`

// ---------- 会话 ----------
await evalJs(clickTab('会话'))
const ganttOpt = (await evalJs(readOption)).find(o => o.cardTitle && o.cardTitle.includes('会话甘特图'))
const ganttChart = ganttOpt && ganttOpt.opt
console.log('gantt', JSON.stringify({
  seriesType: ganttChart && ganttChart.series && ganttChart.series[0] && ganttChart.series[0].type,
  xMin: ganttChart && ganttChart.xAxis && ganttChart.xAxis[0] && ganttChart.xAxis[0].min,
  xMax: ganttChart && ganttChart.xAxis && ganttChart.xAxis[0] && ganttChart.xAxis[0].max,
}))
check('会话: series 类型 custom', ganttChart && ganttChart.series[0].type, 'custom')

// x 轴自适应：跨度应远小于 24h（数据只占 09:00–15:00）
const dayStart = +new Date(`${today}T00:00:00`)
const span = ganttChart && ganttChart.xAxis && ganttChart.xAxis[0] ? (ganttChart.xAxis[0].max - ganttChart.xAxis[0].min) : 0
const spanHours = span / 3600000
console.log('x span hours', spanHours)
check('会话: x 轴跨度收窄(<12h)', spanHours > 0 && spanHours < 12, true)
check('会话: x 轴不从 00:00 起', ganttChart && ganttChart.xAxis && ganttChart.xAxis[0] ? (ganttChart.xAxis[0].min - dayStart) > 3600000 : false, true)

// ---------- 时长：两张独立小倍数图（上时长折线 / 下次数柱状） ----------
await evalJs(clickTab('时长与在线'))
await evalJs('new Promise(r => setTimeout(r, 1600))')
const durEntries = (await evalJs(readOption)).filter(o => o.cardTitle && o.cardTitle.includes('会话时长'))
console.log('duration', JSON.stringify(durEntries.map(e => ({
  seriesType: e.opt.series && e.opt.series[0] && e.opt.series[0].type,
  yCount: e.opt.yAxis ? (Array.isArray(e.opt.yAxis) ? e.opt.yAxis.length : 1) : 0,
  xType: e.opt.xAxis ? (Array.isArray(e.opt.xAxis) ? e.opt.xAxis[0].type : e.opt.xAxis.type) : null,
  xShow: e.opt.xAxis ? (Array.isArray(e.opt.xAxis) ? e.opt.xAxis[0] : e.opt.xAxis).axisLabel?.show : null,
  xRotate: e.opt.xAxis ? (Array.isArray(e.opt.xAxis) ? e.opt.xAxis[0] : e.opt.xAxis).axisLabel?.rotate : null,
}))))
check('时长: 拆成两张小图', durEntries.length, 2)
const durLine = durEntries.find(e => e.opt.series && e.opt.series[0].type === 'line')
const durBar = durEntries.find(e => e.opt.series && e.opt.series[0].type === 'bar')
check('时长: 上方为时长折线', !!durLine, true)
check('时长: 下方为次数柱状', !!durBar, true)
check('时长: 两图各只有一根 y 轴（不再双轴）', durEntries.every(e => {
  const y = e.opt.yAxis
  return y ? (Array.isArray(y) ? y.length : 1) === 1 : false
}), true)
check('时长: 上图 x 轴标签隐藏（共享轴）', durLine ? durLine.opt.xAxis && (Array.isArray(durLine.opt.xAxis) ? durLine.opt.xAxis[0] : durLine.opt.xAxis).axisLabel?.show === false : false, true)
check('时长: 下图 x 轴日期旋转', durBar ? durBar.opt.xAxis && (Array.isArray(durBar.opt.xAxis) ? durBar.opt.xAxis[0] : durBar.opt.xAxis).axisLabel?.rotate === 45 : false, true)

// ---------- 在线用户 ----------
await evalJs('new Promise(r => setTimeout(r, 1500))')
const onlineProbe = await evalJs(`(() => {
  const cards = [...document.querySelectorAll('.el-card')].map(c => ({
    title: (c.querySelector('.dash-card-title') || {}).textContent,
    h: Math.round(c.getBoundingClientRect().height),
    rows: c.querySelectorAll('tbody tr').length,
  }))
  const card = [...document.querySelectorAll('.el-card')].find(c => (c.querySelector('.dash-card-title') || {}).textContent?.includes('在线用户'))
  if (!card) return { found: false, cards }
  const rows = [...card.querySelectorAll('.el-table__body tbody tr')]
  const first = rows[0]
  const devCell = first ? first.querySelector('.deviceCell') : null
  const timeCell = first ? first.querySelector('.timeCell') : null
  return {
    found: true,
    rowCount: rows.length,
    hasDeviceIcon: !!(devCell && devCell.querySelector('svg')),
    deviceText: devCell ? devCell.textContent.trim() : '',
    timeLineCount: timeCell ? timeCell.querySelectorAll('.timeDate, .timeClock').length : 0,
    timeText: timeCell ? timeCell.textContent.trim() : '',
    ipFontFamily: first ? (() => {
      const ip = first.querySelector('.ipCell')
      return ip ? getComputedStyle(ip).fontFamily : ''
    })() : '',
  }
})()`)
console.log('online', JSON.stringify(onlineProbe))
check('在线: 表格存在', onlineProbe.found, true)
check('在线: 设备列有图标', onlineProbe.hasDeviceIcon, true)
check('在线: 登录时间拆两行', onlineProbe.timeLineCount >= 2, true)
check('在线: IP 用等宽字体', /mono|consolas|courier/i.test(onlineProbe.ipFontFamily || ''), true)

console.log('\n' + pass + ' passed, ' + fail + ' failed')
process.exit(fail ? 1 : 0)
