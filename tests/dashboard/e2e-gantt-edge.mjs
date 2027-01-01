import { connect } from './cdp.mjs'

/**
 * 会话甘特图边界回归。
 *
 * A. 数据落在所选日期之外时，x 轴不得反转（min 必须 < max）。
 * B. 「刷新数据」与切换日期并发时，旧日期的在途响应不得覆盖新日期数据。
 *
 * 前置：sso-ui dev 运行中；headless Chrome 开着 CDP。
 */
const BASE = process.env.BASE || 'http://127.0.0.1:8688'
const { send, evalJs, goto, handlers } = await connect()

let pass = 0, fail = 0
const check = (name, actual, expected) => {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) { pass++; console.log('PASS', name) }
  else { fail++; console.log('FAIL', name, '| got', a, '| want', e) }
}

const overview = { activeUsers: 3, newUsers: 1, loginCount: 5, loginFailCount: 0, onlineUsers: 1, onlinePeak: 2, avgSessionSeconds: 600 }
const trend = Array.from({ length: 7 }, (_, i) => ({ date: `2026-10-0${i + 1}`, loginCount: i, loginFailCount: 0, newUsers: i, activeUsers: i }))
// 日期相对「今天」计算，与浏览器端 dayjs() 的本地时区一致
const localDay = (offset) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const online = [{ userId: '1', ip: '192.0.2.1', device: 'web', loginTime: `${localDay(0)} 10:00:00` }]

// 场景 A：请求今天，但后端返回明天的数据（跨天会话 / 数据错位）
const DAY_A = localDay(0)
const dayAIntervals = [
  { userId: 201, sessionId: 'a1', device: 'web', ip: '192.0.2.11', start: `${localDay(1)} 01:00:00`, end: `${localDay(1)} 02:00:00`, status: 'logout' },
]
// 场景 B：今天的响应延迟；昨天的响应较快
const DAY_B_OLD = localDay(0)
const DAY_B_NEW = localDay(-1)
const dayBNewIntervals = [
  { userId: 301, sessionId: 'b1', device: 'web', ip: '192.0.2.21', start: `${localDay(-1)} 09:00:00`, end: `${localDay(-1)} 10:00:00`, status: 'logout' },
]

const MODE = process.env.MODE || 'A'
const sleep = ms => new Promise(r => setTimeout(r, ms))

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
  if (url.includes('/dashboard/session-duration')) return reply({ success: true, code: '0', data: [] })
  if (url.includes('/dashboard/online')) return reply({ success: true, code: '0', data: online })
  if (url.includes('/dashboard/nav')) return reply({ success: true, code: '0', data: [] })
  if (url.includes('/dashboard/session-intervals')) {
    const date = new URL(url).searchParams.get('date')
    if (MODE === 'A') return reply({ success: true, code: '0', data: dayAIntervals })
    // MODE B：旧日期慢响应，新日期快响应
    if (date === DAY_B_OLD) {
      await sleep(4000)
      return reply({ success: true, code: '0', data: [
        { userId: 299, sessionId: 'stale', device: 'web', ip: '192.0.2.99', start: `${DAY_B_OLD} 20:00:00`, end: `${DAY_B_OLD} 21:00:00`, status: 'logout' },
      ] })
    }
    // 新日期也慢一点，确保 fetchAll 的旧日期请求不会先返回
    await sleep(1500)
    return reply({ success: true, code: '0', data: dayBNewIntervals })
  }
  if (url.includes('/kisso/token/verify')) return reply({ success: true, data: fakeJwt })
  await send('Fetch.continueRequest', { requestId })
})
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })
await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })

const readGanttAxis = `(async () => {
  const ecUrl = performance.getEntriesByType('resource').map(e => e.name)
    .filter(n => n.indexOf('echarts_core') >= 0)[0]
  const ec = await import(ecUrl)
  for (const c of document.querySelectorAll('canvas')) {
    const cr = c.getBoundingClientRect()
    if (cr.width < 10 || cr.height < 10) continue
    // 概览 Tab 也有图表；只看标题含「会话甘特图」的卡片
    const card = c.closest('.el-card')
    const title = card ? ((card.querySelector('.dash-card-title') || {}).textContent || '') : ''
    if (!title.includes('会话甘特图')) continue
    let n = c
    for (let i = 0; i < 4 && n; i++) {
      if (n.getAttribute('_echarts_instance_')) {
        const inst = ec.getInstanceByDom(n)
        if (!inst) break
        const o = inst.getOption()
        const xa = o.xAxis && o.xAxis[0]
        return {
          min: xa ? xa.min : null,
          max: xa ? xa.max : null,
          inverted: xa ? xa.inverse === true : null,
          yCats: o.yAxis && o.yAxis[0] ? o.yAxis[0].data : null,
        }
      }
      n = n.parentElement
    }
  }
  return null
})()`

const clickTab = label => `(async () => {
  const tab = [...document.querySelectorAll('.el-tabs__item')].find(t => t.textContent.includes(${JSON.stringify(label)}))
  if (tab) tab.click()
  await new Promise(r => setTimeout(r, 1800))
})()`

await goto(BASE + '/', { settle: 2000 })
await evalJs("localStorage.setItem('sso-theme', JSON.stringify({ mode: 'manual', skin: 'default', base: 'light' }))")
await goto(BASE + '/', { settle: 2400 })
await evalJs(clickTab('会话'))

if (MODE === 'A') {
  const axis = await evalJs(readGanttAxis)
  console.log('A axis', JSON.stringify(axis))
  check('A: 轴有值', axis != null, true)
  check('A: 轴不反转 (min < max)', axis && axis.min < axis.max, true)
  check('A: 轴未反向标记', axis && axis.inverted === false, true)
  check('A: 轴范围仍在当日', axis && axis.min >= +new Date(`${DAY_A}T00:00:00`) && axis.max <= +new Date(`${DAY_A}T23:59:59.999`), true)
} else {
  // B：先切日期到 10-21（慢响应 3s 在途），再点「刷新数据」。
  // 刷新必须沿用用户已选的 10-21，不能回退到 gantt.value.date 的旧值。
  // 注意：按钮文案匹配，不用 .welcomeBanner（CSS Modules 会把类名哈希化）
  const pickDate = async (day) => evalJs(`(async () => {
    const input = document.querySelector('.el-tab-pane:not([style*="display: none"]) .el-date-editor input') || document.querySelector('.el-date-editor input')
    if (!input) return 'no-input'
    input.focus()
    input.click()
    await new Promise(r => setTimeout(r, 600))
    const cells = [...document.querySelectorAll('.el-date-table td')]
      .filter(td => !td.classList.contains('disabled') && !td.classList.contains('prev-month') && !td.classList.contains('next-month'))
    const target = cells.find(td => (td.textContent || '').trim() === ${JSON.stringify(day)})
    if (!target) return 'no-cell'
    const cell = target.querySelector('.el-date-table-cell') || target
    for (const type of ['mousedown', 'mouseup', 'click']) {
      cell.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }))
    }
    await new Promise(r => setTimeout(r, 500))
    return input.value
  })()`)

  const clickRefresh = () => evalJs(`(async () => {
    const btn = [...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === '刷新数据')
    if (!btn) return false
    btn.click()
    await new Promise(r => setTimeout(r, 200))
    return true
  })()`)

  // 面板里按「日」点选，日号取自相对日期（跨月时数字会回绕，用 getDate 取真实值）
  const dayNum = offset => String(new Date(new Date().setDate(new Date().getDate() + offset)).getDate())
  const picked = await pickDate(dayNum(-1))
  console.log('pick result', picked)
  const refreshed = await clickRefresh()
  console.log('refresh clicked', refreshed)
  await sleep(6000)
  const axis = await evalJs(readGanttAxis)
  const picker = await evalJs(`(() => { const i = document.querySelector('.el-tab-pane:not([style*="display: none"]) .el-date-editor input') || document.querySelector('.el-date-editor input'); return i ? i.value : '' })()`)
  console.log('B axis', JSON.stringify({ axis, picker }))
  check('B: 刷新按钮存在', refreshed, true)
  check('B: 日期选择器已是新日期', picker, DAY_B_NEW)
  check('B: 刷新后仍是新日期数据', axis && axis.yCats, ['用户 301'])
  check('B: 轴不反转 (min < max)', axis && axis.min < axis.max, true)

  // B2：A→B→A 快速切换，最终必须停在 A（今天）且显示 A 的数据
  await pickDate(dayNum(0))
  await sleep(300)
  await pickDate(dayNum(-1))
  await sleep(300)
  await pickDate(dayNum(0))
  await sleep(7000)
  const axis2 = await evalJs(readGanttAxis)
  const picker2 = await evalJs(`(() => { const i = document.querySelector('.el-tab-pane:not([style*="display: none"]) .el-date-editor input') || document.querySelector('.el-date-editor input'); return i ? i.value : '' })()`)
  console.log('B2 axis', JSON.stringify({ axis2, picker2 }))
  check('B2: 最终选择器停在 A', picker2, DAY_B_OLD)
  check('B2: 最终图表是 A 的数据', axis2 && axis2.yCats, ['用户 299'])
  check('B2: 轴不反转', axis2 && axis2.min < axis2.max, true)
}

console.log('\n' + pass + ' passed, ' + fail + ' failed')
process.exit(fail ? 1 : 0)
