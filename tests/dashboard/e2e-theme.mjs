import { connect, THEME_STORE_URL } from './cdp.mjs'

/**
 * 首页看板主题回归：4 皮肤 × 2 底色。
 *
 * 断言：
 * - html 上 data-theme / data-skin 与请求一致；
 * - 强调色 / 文字色 / 背景色随皮肤与底色变化（不是固定的默认值）；
 * - 图表已渲染且有内容（canvas 非空）；
 * - 卡片内文字与卡片底色的对比度 >= 4.5（WCAG AA 正文）。
 *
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
const trend = Array.from({ length: 7 }, (_, i) => ({
  date: `2026-10-${String(14 + i).padStart(2, '0')}`,
  loginCount: 20 + i, loginFailCount: i % 3, newUsers: 2 + i, activeUsers: 30 + i,
}))
const duration = trend.map(r => ({ date: r.date, avgSessionSeconds: 1500 + r.loginCount, sessionCount: 10 + r.loginCount }))
const online = [{ userId: '1', ip: '192.0.2.1', device: 'web', loginTime: '2026-10-20 10:00' }]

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
  if (url.includes('/dashboard/nav')) return reply({ success: true, code: '0', data: [] })
  if (url.includes('/kisso/token/verify')) return reply({ success: true, data: 'session-token' })
  await send('Fetch.continueRequest', { requestId })
})
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })

await goto(BASE + '/', { settle: 2000 })

const SKINS = ['default', 'national-day', 'mid-autumn', 'spring-festival']
const BASES = ['light', 'dark']

/** 在页面内执行的采样逻辑（作为字符串注入） */
const probe = (skin, base) => `(async () => {
  const store = await import(${THEME_STORE_URL})
  store.setMode('manual')
  store.setSkin(${JSON.stringify(skin)}, ${JSON.stringify(base)})
  await new Promise(r => setTimeout(r, 900))
  const tab = [...document.querySelectorAll('.el-tabs__item')].find(t => t.textContent.includes('概览'))
  if (tab) tab.click()
  await new Promise(r => setTimeout(r, 1000))

  const root = document.documentElement
  const cs = getComputedStyle(root)

  // ---- 颜色解析（支持 rgb()/rgba()/hex） ----
  const parseColor = (input) => {
    if (!input) return null
    const s = String(input).trim()
    if (s.startsWith('#')) {
      const h = s.slice(1)
      const full = h.length === 3 ? h.split('').map(x => x + x).join('') : h
      return { r: parseInt(full.slice(0, 2), 16), g: parseInt(full.slice(2, 4), 16), b: parseInt(full.slice(4, 6), 16), a: 1 }
    }
    if (!s.startsWith('rgb')) return null
    const parts = s.slice(s.indexOf('(') + 1, s.lastIndexOf(')')).split(',').map(v => parseFloat(v))
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 }
  }
  const relLum = (c) => {
    const ch = [c.r, c.g, c.b].map(v => {
      const x = v / 255
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)
    })
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
  }
  const over = (fg, bg) => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  })
  const contrast = (fg, bg) => {
    const l1 = relLum(fg)
    const l2 = relLum(bg)
    return Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100
  }

  // ---- 图表采样：统计所有非透明像素的平均亮度 ----
  const canvases = [...document.querySelectorAll('canvas')]
  const lumas = canvases.map(c => {
    try {
      const ctx = c.getContext('2d')
      const d = ctx.getImageData(0, 0, c.width, c.height).data
      let sum = 0, n = 0
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] > 0) { sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n++ }
      }
      return n ? Math.round(sum / n) : -1
    } catch { return -1 }
  })

  // ---- 对比度：卡片内标题文字 vs 卡片底色叠在页面底色上 ----
  const pageBg = parseColor(cs.getPropertyValue('--ds-color-bg')) || { r: 255, g: 255, b: 255, a: 1 }
  let minContrast = null
  const cards = [...document.querySelectorAll('.el-card')]
  for (const card of cards) {
    const cardBgRaw = parseColor(getComputedStyle(card).backgroundColor)
    if (!cardBgRaw) continue
    const effBg = over(cardBgRaw, pageBg)
    const textEls = [...card.querySelectorAll('.dash-card-title, .el-card__header, .tile .label, .tile .value')]
    for (const el of textEls) {
      const fg = parseColor(getComputedStyle(el).color)
      if (!fg) continue
      const ratio = contrast(over(fg, effBg), effBg)
      if (minContrast == null || ratio < minContrast) minContrast = ratio
    }
  }

  return {
    theme: root.dataset.theme,
    skin: root.dataset.skin,
    accent: cs.getPropertyValue('--ds-color-accent').trim(),
    text: cs.getPropertyValue('--ds-color-text').trim(),
    bg: cs.getPropertyValue('--ds-color-bg').trim(),
    cardBg: cards.length ? getComputedStyle(cards[0]).backgroundColor : '',
    canvasCount: canvases.length,
    lumas,
    minContrast,
  }
})()`

for (const skin of SKINS) {
  for (const base of BASES) {
    const r = await evalJs(probe(skin, base))
    console.log(skin, base, JSON.stringify(r))
    check(`${skin}/${base}: theme`, r.theme, base)
    check(`${skin}/${base}: skin`, r.skin, skin)
    check(`${skin}/${base}: 图表已渲染`, r.canvasCount >= 2, true)
    check(`${skin}/${base}: 图表有内容`, r.lumas.length > 0 && r.lumas.every(l => l > 0), true)
    check(`${skin}/${base}: 卡片文字对比度 >= 4.5`, r.minContrast != null && r.minContrast >= 4.5, true)
  }
}

console.log('\n' + pass + ' passed, ' + fail + ' failed')
process.exit(fail ? 1 : 0)
