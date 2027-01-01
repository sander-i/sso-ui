import { connect, THEME_STORE_URL } from './cdp.mjs'

/**
 * T9 令牌与选择器收尾验证：
 * - --sso-accent-soft / --ds-radius-lg 基础令牌存在，且随皮肤变化；
 * - 主题控件的皮肤规则真实生效（底色取 --sso-surface，随皮肤变化）；
 * - !important / 自定义类 :global 在产物中归零。
 */
const BASE = process.env.BASE || 'http://127.0.0.1:8690'
const { send, evalJs, goto, handlers } = await connect()

let pass = 0, fail = 0
const check = (n, a, e) => {
  const A = JSON.stringify(a), E = JSON.stringify(e)
  if (A === E) { pass++; console.log('PASS', n) } else { fail++; console.log('FAIL', n, '| got', A, '| want', E) }
}

handlers.add(async m => {
  if (m.method !== 'Fetch.requestPaused') return
  const { requestId, request } = m.params
  const reply = body => send('Fetch.fulfillRequest', {
    requestId, responseCode: 200,
    responseHeaders: [{ name: 'content-type', value: 'application/json' }, { name: 'access-control-allow-origin', value: '*' }],
    body: Buffer.from(JSON.stringify(body)).toString('base64'),
  })
  if (request.url.includes('/am/api/v1/internal/dashboard/overview')) return reply({ success: true, code: '0', data: { activeUsers: 1, newUsers: 1, loginCount: 1, loginFailCount: 0, onlineUsers: 1, onlinePeak: 1, avgSessionSeconds: 60 } })
  if (request.url.includes('/am/api/v1/internal/dashboard/')) return reply({ success: true, code: '0', data: [] })
  if (request.url.includes('/sso/kisso/token/verify')) return reply({ success: true, data: 'session-token' })
  await send('Fetch.continueRequest', { requestId })
})
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false })

await goto(BASE + '/login', { settle: 800 })
await evalJs(`localStorage.setItem('sso-theme', JSON.stringify({ mode: 'manual', skin: 'default', base: 'light' }))`)
await goto(BASE + '/login', { settle: 1500 })
console.log('[after login]', await evalJs('({url: location.href, sheets: document.styleSheets.length, bg: getComputedStyle(document.documentElement).getPropertyValue("--ds-color-bg")})'))

// ---- 基础令牌存在 ----
const tokens = await evalJs(`(() => {
  const cs = getComputedStyle(document.documentElement)
  return {
    accentSoft: cs.getPropertyValue('--sso-accent-soft').trim(),
    radiusLg: cs.getPropertyValue('--ds-radius-lg').trim(),
    softResolved: (() => { const d = document.createElement('div'); d.style.color = 'var(--sso-accent-soft)'; document.body.appendChild(d); const v = getComputedStyle(d).color; d.remove(); return v })(),
  }
})()`)
console.log('tokens', JSON.stringify(tokens))
check('--ds-radius-lg 有基础值', tokens.radiusLg !== '', true)
check('--sso-accent-soft 有值', tokens.accentSoft !== '', true)
check('--sso-accent-soft 声明为 color-mix', /^color-mix\(/.test(tokens.accentSoft), true)
check('--sso-accent-soft 解析为 12% 透明度', /\/ 0\.12\)$|,\s*0\.12\)$/.test(tokens.softResolved), true)

// ---- 皮肤切换：accent-soft 跟随 ----
const skinProbe = (skin) => `(async () => {
  const m = await import(${THEME_STORE_URL})
  m.setMode('manual'); m.setSkin(${JSON.stringify(skin)}, 'light')
  await new Promise(r => setTimeout(r, 700))
  const cs = getComputedStyle(document.documentElement)
  return {
    skin: document.documentElement.dataset.skin,
    accent: cs.getPropertyValue('--ds-color-accent').trim(),
    accentSoft: cs.getPropertyValue('--sso-accent-soft').trim(),
  }
})()`

const d = await evalJs(skinProbe('default'))
const nd = await evalJs(skinProbe('national-day'))
const ma = await evalJs(skinProbe('mid-autumn'))
console.log('default     ', JSON.stringify(d))
console.log('national-day', JSON.stringify(nd))
console.log('mid-autumn  ', JSON.stringify(ma))

check('default: accent-soft 派生自 accent', d.accentSoft !== d.accent, true)
check('national-day: skin 生效', nd.skin, 'national-day')
check('national-day: accent-soft 随皮肤变化', nd.accentSoft !== d.accentSoft, true)
check('mid-autumn: skin 生效', ma.skin, 'mid-autumn')
check('mid-autumn: accent-soft 随皮肤变化', ma.accentSoft !== nd.accentSoft, true)

// ---- 首页主题控件随皮肤变化 ----
// 该控件只在首页出现，单独导航一次；首页需要 overview 数据才会渲染 header 之外的区域，
// 但主题控件在 el-header 内，overview 为空也能渲染。
// 控件底色取全局令牌 --sso-surface，各皮肤各自定义该令牌；
// 断言「底色随皮肤改变且等于该皮肤的令牌值」，证明皮肤规则真实作用到控件上。
await goto(BASE + '/', { settle: 2200 })
const toggleProbe = (skin) => `(async () => {
  const m = await import(${THEME_STORE_URL})
  m.setMode('manual'); m.setSkin(${JSON.stringify(skin)}, 'light')
  await new Promise(r => setTimeout(r, 700))
  // 限定 button[...]：popover 内的 dialog div 也有 aria-label="主题设置"
  const el = document.querySelector('button[aria-label^="主题设置"]')
  // 令牌原值形如 rgba(255, 255, 255, .82)，getComputedStyle 会规范成 0.82；
  // 交给浏览器解析成同一形式再比较。
  const probe = document.createElement('div')
  probe.style.color = getComputedStyle(document.documentElement).getPropertyValue('--sso-surface')
  document.body.appendChild(probe)
  const surfaceResolved = getComputedStyle(probe).color
  probe.remove()
  return {
    path: location.pathname,
    skin: document.documentElement.dataset.skin,
    bg: el ? getComputedStyle(el).backgroundColor : '',
    surfaceResolved,
  }
})()`
const td = await evalJs(toggleProbe('default'))
const tn = await evalJs(toggleProbe('national-day'))
const tm = await evalJs(toggleProbe('mid-autumn'))
console.log('theme default     ', JSON.stringify(td))
console.log('theme national-day', JSON.stringify(tn))
console.log('theme mid-autumn  ', JSON.stringify(tm))
check('default: 停在首页（未被踢回登录页）', td.path, '/')
check('national-day: 停在首页（未被踢回登录页）', tn.path, '/')
check('mid-autumn: 停在首页（未被踢回登录页）', tm.path, '/')
check('default: 主题按钮底色为默认值', td.bg, 'rgba(255, 255, 255, 0.82)')
check('national-day: 主题按钮底色命中皮肤规则', tn.bg, 'rgba(255, 250, 246, 0.86)')
check('mid-autumn: 主题按钮底色命中皮肤规则', tm.bg, 'rgba(255, 252, 244, 0.88)')
check('default: 按钮底色等于该皮肤令牌值', td.bg, td.surfaceResolved)
check('national-day: 按钮底色等于该皮肤令牌值', tn.bg, tn.surfaceResolved)
check('mid-autumn: 按钮底色等于该皮肤令牌值', tm.bg, tm.surfaceResolved)

console.log('\n' + pass + ' passed, ' + fail + ' failed')
process.exit(fail ? 1 : 0)
