import { connect } from './cdp.mjs'

/**
 * Dashboard 双分辨率回归：1920×1080 / 2560×1440 / 1366×768。
 * 断言：档位令牌取值、无页面级滚动、Tab 内容区独立滚动、图表有尺寸且不溢出。
 * 前置：sso-ui dev 运行中；headless Chrome 开着 CDP。
 */
const BASE = process.env.BASE || 'http://127.0.0.1:8690'
const { send, evalJs, goto, handlers } = await connect()

let pass = 0
let fail = 0
const check = (name, actual, expected) => {
  const a = JSON.stringify(actual)
  const e = JSON.stringify(expected)
  if (a === e) { pass++; console.log('PASS', name) }
  else { fail++; console.log('FAIL', name, '| got', a, '| want', e) }
}

const overview = {
  activeUsers: 120, newUsers: 8, loginCount: 340, loginFailCount: 3,
  onlineUsers: 12, onlinePeak: 30, avgSessionSeconds: 1800,
}
const trend = Array.from({ length: 30 }, (_, i) => ({
  date: `2026-10-${String(1 + (i % 30)).padStart(2, '0')}`,
  loginCount: 20 + i, loginFailCount: i % 3, newUsers: 2 + i, activeUsers: 30 + i,
}))
const duration = trend.map(r => ({ date: r.date, avgSessionSeconds: 1500 + r.loginCount, sessionCount: 10 + r.loginCount }))
const online = Array.from({ length: 12 }, (_, i) => ({
  userId: String(i + 1), ip: '192.0.2.' + (i + 1), device: 'web', loginTime: '2026-10-20 10:00',
}))
const gantt = Array.from({ length: 20 }, (_, i) => ({
  userId: 100 + i, sessionId: 's' + i, device: 'web', ip: '192.0.2.' + i,
  start: `2026-10-22 0${i % 9}:00:00`, end: `2026-10-22 1${i % 9}:30:00`, status: 'logout',
}))

const NAV_ROWS = parseInt(process.env.NAV || '0', 10)
const navItems = Array.from({ length: NAV_ROWS }, (_, i) => ({
  id: i + 1, name: '平台 ' + (i + 1), code: 'app' + i, clientId: 'client-' + i,
  entryUrl: 'http://sso.example.com:10001/guard/sso/login?redirect=/',
}))

// 首页 fetchNav 会 base64 解 JWT payload 取 jti 作为 userId，故 stub 必须是真 JWT 结构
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
    requestId,
    responseCode: 200,
    responseHeaders: [
      { name: 'content-type', value: 'application/json' },
      { name: 'access-control-allow-origin', value: '*' },
    ],
    body: Buffer.from(JSON.stringify(body)).toString('base64'),
  })
  if (url.includes('/dashboard/overview')) return reply({ success: true, code: '0', data: overview })
  if (url.includes('/dashboard/login-trend')) return reply({ success: true, code: '0', data: trend })
  if (url.includes('/dashboard/user-growth')) return reply({ success: true, code: '0', data: trend })
  if (url.includes('/dashboard/session-duration')) return reply({ success: true, code: '0', data: duration })
  if (url.includes('/dashboard/online')) return reply({ success: true, code: '0', data: online })
  if (url.includes('/dashboard/session-intervals')) return reply({ success: true, code: '0', data: gantt })
  if (url.includes('/dashboard/nav')) return reply({ success: true, code: '0', data: navItems })
  if (url.includes('/kisso/token/verify')) return reply({ success: true, data: fakeJwt })
  await send('Fetch.continueRequest', { requestId })
})
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })

const probe = tabLabel => `(async () => {
  const main = document.querySelector('.el-main')
  const cs = main ? getComputedStyle(main) : null
  const tile = document.querySelector('.tile .label')
  const tiles = document.querySelector('.tiles')
  const tabContent = document.querySelector('.el-tabs__content')
  const tab = [...document.querySelectorAll('.el-tabs__item')].find(t => t.textContent.includes(${JSON.stringify(tabLabel)}))
  if (tab) tab.click()
  await new Promise(r => setTimeout(r, 1400))
  const canvases = [...document.querySelectorAll('canvas')]
  // echarts 实例挂在 canvas 祖先节点上；用它取真实生效的 option
  const ecUrl = performance.getEntriesByType('resource').map(e => e.name)
    .filter(n => n.indexOf('echarts_core') >= 0)[0]
  const ec = ecUrl ? await import(ecUrl) : null
  const chartOpts = ec ? canvases.map(c => {
    let n = c
    for (let i = 0; i < 4 && n; i++) {
      if (n.getAttribute('_echarts_instance_')) {
        const inst = ec.getInstanceByDom(n)
        return inst ? inst.getOption() : null
      }
      n = n.parentElement
    }
    return null
  }) : []
  return {
    gap: cs ? cs.getPropertyValue('--dash-gap').trim() : '',
    fontBase: tile ? getComputedStyle(tile).fontSize : '',
    tileGap: tiles ? getComputedStyle(tiles).columnGap : '',
    tileCount: document.querySelectorAll('.tile').length,
    pageOverflow: document.documentElement.scrollHeight - window.innerHeight,
    mainOverflow: main ? main.scrollHeight - main.clientHeight : -1,
    tabContentScrollable: tabContent ? tabContent.scrollHeight > tabContent.clientHeight : false,
    canvasCount: canvases.length,
    canvasSizes: canvases.map(c => [c.clientWidth, c.clientHeight]),
    chartOverflowX: [...document.querySelectorAll('.el-card')]
      .map(c => c.scrollWidth - c.clientWidth).filter(v => v > 0),
    // 图表是否被挤出 Tab 内容区（Rule 2：内容必须收在 Tab 内）
    canvasBelowTabContent: canvases.filter(c => {
      if (!tabContent) return false
      const cr = c.getBoundingClientRect()
      const tr = tabContent.getBoundingClientRect()
      return cr.bottom > tr.bottom + 2 || cr.top < tr.top - 2
    }).length,
    tabContentHeight: tabContent ? Math.round(tabContent.clientHeight) : -1,
    navHeight: (() => {
      const nav = document.querySelector('.navCard')
      return nav ? Math.round(nav.getBoundingClientRect().height) : 0
    })(),
    axisFonts: chartOpts.map(o => o && o.xAxis && o.xAxis[0] && o.xAxis[0].axisLabel && o.xAxis[0].axisLabel.fontSize),
    hideOverlap: chartOpts.map(o => o && o.xAxis && o.xAxis[0] && o.xAxis[0].axisLabel && o.xAxis[0].axisLabel.hideOverlap),
    legendFonts: chartOpts.map(o => o && o.legend && o.legend[0] && o.legend[0].textStyle && o.legend[0].textStyle.fontSize),
  }
})()`

const widths = {}
const run = async (w, h, expectGap, expectFont, chartFont, tabLabel, hasCharts) => {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false })
  await goto(BASE + '/', { settle: 1800 })
  await evalJs("localStorage.setItem('sso-theme', JSON.stringify({ mode: 'manual', skin: 'default', base: 'light' }))")
  await goto(BASE + '/', { settle: 2000 })
  const r = await evalJs(probe(tabLabel))
  console.log(`${w}x${h}`, JSON.stringify(r))
  const tag = `${w}x${h}`
  check(`${tag}: 档位间距`, r.gap, expectGap)
  check(`${tag}: 指标字号`, r.fontBase, expectFont)
  check(`${tag}: 指标卡间距`, r.tileGap, expectGap)
  check(`${tag}: 指标卡齐全`, r.tileCount, 4)
  check(`${tag}: 无页面级滚动`, r.pageOverflow <= 1, true)
  check(`${tag}: 主区无溢出`, r.mainOverflow <= 1, true)
  if (hasCharts) {
    widths[w] = r.canvasSizes[0] ? r.canvasSizes[0][0] : 0
    check(`${tag}: 图表已渲染`, r.canvasCount >= 2, true)
    check(`${tag}: 图表有高度`, r.canvasSizes.length > 0 && r.canvasSizes.every(([, hh]) => hh > 100), true)
    check(`${tag}: 轴字号跟随档位`, r.axisFonts, [chartFont, chartFont])
    check(`${tag}: 轴标签防重叠`, r.hideOverlap, [true, true])
    check(`${tag}: 图例字号跟随档位`, r.legendFonts, [chartFont, chartFont])
  }
  check(`${tag}: 卡片无横向溢出`, r.chartOverflowX.length, 0)
  if (hasCharts) {
    check(`${tag}: 图表收在 Tab 内`, r.canvasBelowTabContent, 0)
    check(`${tag}: Tab 内容区有高度`, r.tabContentHeight > 60, true)
  }
}

// 跨档实时缩放：2K → 1080P，轴字号必须跟随新档位重绘
const liveResize = async () => {
  await send('Emulation.setDeviceMetricsOverride', { width: 2560, height: 1440, deviceScaleFactor: 1, mobile: false })
  await goto(BASE + '/', { settle: 1800 })
  await evalJs("localStorage.setItem('sso-theme', JSON.stringify({ mode: 'manual', skin: 'default', base: 'light' }))")
  await goto(BASE + '/', { settle: 2000 })
  const before = await evalJs(probe('概览'))
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
  await evalJs('new Promise(r => setTimeout(r, 1200))')
  const after = await evalJs(`(async () => {
    const ecUrl = performance.getEntriesByType('resource').map(e => e.name)
      .filter(n => n.indexOf('echarts_core') >= 0)[0]
    const ec = await import(ecUrl)
    const canvases = [...document.querySelectorAll('canvas')]
    const opts = canvases.map(c => {
      let n = c
      for (let i = 0; i < 4 && n; i++) {
        if (n.getAttribute('_echarts_instance_')) {
          const inst = ec.getInstanceByDom(n)
          return inst ? inst.getOption() : null
        }
        n = n.parentElement
      }
      return null
    })
    return {
      axisFonts: opts.map(o => o && o.xAxis && o.xAxis[0] && o.xAxis[0].axisLabel && o.xAxis[0].axisLabel.fontSize),
      gap: getComputedStyle(document.querySelector('.el-main')).getPropertyValue('--dash-gap').trim(),
    }
  })()`)
  console.log('live 2560->1920', JSON.stringify({ before: before.axisFonts, after }))
  check('跨档缩放: 2K 初始轴字号', before.axisFonts, [14, 14])
  check('跨档缩放: 降到 1080P 后轴字号跟随', after.axisFonts, [12, 12])
  check('跨档缩放: 降到 1080P 后间距跟随', after.gap, '16px')
}

await run(1920, 1080, '16px', '14px', 12, '概览', true)
await run(2560, 1440, '24px', '16px', 14, '概览', true)
await run(1366, 768, '16px', '14px', 12, '概览', false)
await liveResize()

// 平台导航满载时（后端可返回几十个平台），图表仍必须收在 Tab 内
if (NAV_ROWS > 0) {
  const stress = async (w, h) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false })
    await goto(BASE + '/', { settle: 1800 })
    await evalJs("localStorage.setItem('sso-theme', JSON.stringify({ mode: 'manual', skin: 'default', base: 'light' }))")
    await goto(BASE + '/', { settle: 2200 })
    const r = await evalJs(probe('概览'))
    console.log(`nav${NAV_ROWS} ${w}x${h}`, JSON.stringify(r))
    check(`nav满载 ${w}x${h}: 导航已渲染`, r.navHeight > 100, true)
    check(`nav满载 ${w}x${h}: 图表收在 Tab 内`, r.canvasBelowTabContent, 0)
    // 1366×768 是兜底档（非 1080P/2K），导航满载时 Tab 内容区只剩 ~380px，
    // 两张图各分到 ~135px 已是物理极限；内容仍可在 Tab 内滚动，故阈值取 120
    check(`nav满载 ${w}x${h}: 图表高度可用`, r.canvasSizes.length > 0 && r.canvasSizes.every(([, hh]) => hh >= 120), true)
    check(`nav满载 ${w}x${h}: Tab 内容区有高度`, r.tabContentHeight > 60, true)
    check(`nav满载 ${w}x${h}: 无页面级滚动`, r.pageOverflow <= 1, true)
    check(`nav满载 ${w}x${h}: 主区无溢出`, r.mainOverflow <= 1, true)
  }
  await stress(1366, 768)
  await stress(1920, 1080)
}

// 2K 档必须真正用上更宽的画布，否则 max-width 把它压回 1080P 布局
check('2K 图表宽于 1080P', widths[2560] > widths[1920] * 1.15, true)

console.log('\n' + pass + ' passed, ' + fail + ' failed')
process.exit(fail ? 1 : 0)
