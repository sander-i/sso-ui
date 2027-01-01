import { connect } from './cdp.mjs'
import fs from 'node:fs'
import path from 'node:path'

/**
 * T12 视觉回归：背景模式 + 8 主题块背景图矩阵 + 透明度线性 + Chromium 103 降级。
 *
 * 产物：docs/reports/assets/T12/*.png
 * 前置：sso-ui dev 运行中（默认 8690）；headless Chrome 开着 CDP（默认 9333）。
 *
 * 断言读**计算后样式**（getComputedStyle）。三处易踩的坑，已在本脚本内规避：
 * 1. 同 URL 的 Page.navigate 不会重载 → 每步带唯一 `_t` 参数，避免 themeStore 单例与
 *    定制化缓存跨用例残留。
 * 2. `--login-bg-opacity` 由 useLoginSkin 内联写在 LoginShell 根元素上 → 必须设在
 *    该元素（而不是 documentElement），否则被内联值 100 覆盖。
 * 3. `@supports` 是 CSS 解析期求值，改写 JS 的 `CSS.supports` 不影响已解析规则 →
 *    降级验证改为「样式表结构断言」：顶层 rgba 规则独立存在，color-mix 只在
 *    @supports 块内。
 */
const BASE = process.env.BASE || 'http://127.0.0.1:8690'
const OUT = path.resolve('docs/reports/assets/T12')
const { send, evalJs, goto, handlers } = await connect()
fs.mkdirSync(OUT, { recursive: true })

let pass = 0
let fail = 0
const check = (n, a, e) => {
  const A = JSON.stringify(a), E = JSON.stringify(e)
  if (A === e || A === JSON.stringify(e)) { pass++; console.log('PASS', n) }
  else { fail++; console.log('FAIL', n, '| got', A, '| want', JSON.stringify(e)) }
}

/** 定制化接口桩：按 clientId 返回不同配置 */
const CUSTOM = {
  't12-photo': { version: 2, backgroundMode: 'photo' },
  't12-gradient': { version: 2, backgroundMode: 'gradient' },
  't12-solid': { version: 2, backgroundMode: 'solid', backgroundColor: '#0b6b52' },
  't12-invalid': { version: 2, backgroundMode: 'video', backgroundColor: 'red;url(x)' },
  't12-photo-assets': {
    version: 2,
    backgroundMode: 'photo',
    assets: { lightBackground: '/login/back/313664.jpg', darkBackground: '/login/back/314496.jpg' },
  },
  't12-opacity-0': { version: 2, backgroundMode: 'photo', web: { opacities: { background: 0 } } },
  't12-opacity-50': { version: 2, backgroundMode: 'photo', web: { opacities: { background: 50 } } },
  't12-opacity-100': { version: 2, backgroundMode: 'photo', web: { opacities: { background: 100 } } },
}

handlers.add(async m => {
  if (m.method !== 'Fetch.requestPaused') return
  const { requestId, request } = m.params
  const url = request.url
  const reply = body => send('Fetch.fulfillRequest', {
    requestId, responseCode: 200,
    responseHeaders: [
      { name: 'content-type', value: 'application/json' },
      { name: 'access-control-allow-origin', value: '*' },
    ],
    body: Buffer.from(JSON.stringify(body)).toString('base64'),
  })
  if (url.includes('/sso/oauth/customization')) {
    const id = new URL(url).searchParams.get('client_id') || ''
    const data = CUSTOM[id]
    return reply({ success: true, code: '0', data: data ?? null })
  }
  if (url.includes('/kisso/token/verify')) return reply({ success: true, data: null })
  await send('Fetch.continueRequest', { requestId })
})
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })

let seq = 0

/**
 * 打开登录页：唯一 query 强制重载 + 清定制化缓存 + 预设主题。
 * 先落到 about:blank 保证 origin 切换，再写 localStorage。
 */
const open = async (clientId, { base = 'light', skin = 'default', settle = 1300 } = {}) => {
  seq += 1
  await goto(BASE + '/login?_t=' + seq, { settle: 350 })
  await evalJs(`(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith('sso-client-custom:')) localStorage.removeItem(k)
    localStorage.setItem('sso-theme', JSON.stringify({ mode: 'manual', skin: ${JSON.stringify(skin)}, base: ${JSON.stringify(base)} }))
  })()`)
  const q = new URLSearchParams({ _t: String(seq + 1000) })
  if (clientId) q.set('client_id', clientId)
  await goto(BASE + '/login?' + q.toString(), { settle })
  return evalJs(probe)
}

const shot = async name => {
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64'))
}

/** 读背景层与卡片的关键计算样式 */
const probe = `(() => {
  const shell = document.querySelector('.relative.flex.flex-col')
  const bgLayer = shell ? shell.querySelector(':scope > div[aria-hidden="true"].absolute') : null
  const backdrop = document.querySelector('.sso-backdrop')
  const main = document.querySelector('main')
  const cs = bgLayer ? getComputedStyle(bgLayer) : null
  const ms = main ? getComputedStyle(main) : null
  return {
    hasBgLayer: !!bgLayer,
    hasBackdrop: !!backdrop,
    bgImage: cs ? cs.backgroundImage : '',
    bgColor: cs ? cs.backgroundColor : '',
    bgSize: cs ? cs.backgroundSize : '',
    bgOpacity: cs ? cs.opacity : '',
    cardClass: main ? main.className.includes('sso-login-card') : false,
    cardBg: ms ? ms.backgroundColor : '',
    cardBackdrop: ms ? (ms.backdropFilter || ms.webkitBackdropFilter || '') : '',
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    theme: document.documentElement.dataset.theme,
    skin: document.documentElement.dataset.skin,
    bgImageVar: getComputedStyle(document.documentElement).getPropertyValue('--login-bg-image').trim(),
  }
})()`

/** 从 color(srgb r g b / a) 或 rgba(r,g,b,a) 里取 alpha */
const alphaOf = css => {
  const m = /\/\s*([\d.]+)\s*\)/.exec(css) || /,\s*([\d.]+)\s*\)/.exec(css)
  return m ? Number(m[1]) : 1
}

await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false })

// ---------------- 1. 默认（无定制）→ 照片 + 半透明卡片 ----------------
const plain = await open('')
await shot('01-default-photo-light-1280')
console.log('default:', JSON.stringify(plain))
check('默认：有独立背景层', plain.hasBgLayer, true)
check('默认：无 .sso-backdrop 网格层', plain.hasBackdrop, false)
check('默认：背景是照片（url）', /^url\("/.test(plain.bgImage), true)
check('默认：卡片带 sso-login-card', plain.cardClass, true)
check('默认：卡片半透明（alpha < 1）', alphaOf(plain.cardBg) < 1, true)
check('默认：无横向溢出', plain.scrollW, plain.innerW)

// ---------------- 2. gradient → 网格光晕，无照片 ----------------
const grad = await open('t12-gradient')
await shot('02-gradient-light-1280')
console.log('gradient:', JSON.stringify(grad))
check('gradient：渲染 .sso-backdrop', grad.hasBackdrop, true)
check('gradient：无照片背景层', grad.hasBgLayer, false)

// ---------------- 3. solid → 纯色铺满 ----------------
const solid = await open('t12-solid')
await shot('03-solid-light-1280')
console.log('solid:', JSON.stringify(solid))
check('solid：有背景层', solid.hasBgLayer, true)
check('solid：背景无图', solid.bgImage, 'none')
check('solid：背景为配置纯色', solid.bgColor, 'rgb(11, 107, 82)')

// ---------------- 4. 非法 backgroundMode / 非法色值 → 回落 photo ----------------
const invalid = await open('t12-invalid')
await shot('04-invalid-falls-back-photo-light-1280')
console.log('invalid:', JSON.stringify(invalid))
check('非法模式：回落照片背景', /^url\("/.test(invalid.bgImage), true)
check('非法色值：不写 --login-bg-color', await evalJs(
  `getComputedStyle(document.documentElement).getPropertyValue('--login-bg-color').trim()`), '')

// ---------------- 5. 8 主题块背景图矩阵 ----------------
const MATRIX = [
  ['default', 'light', '313661.jpg'],
  ['default', 'dark', '314505.jpg'],
  ['national-day', 'light', 'national_day.jpeg'],
  ['national-day', 'dark', 'national_day.jpeg'],
  ['mid-autumn', 'light', '314505.jpg'],
  ['mid-autumn', 'dark', '314505.jpg'],
  ['spring-festival', 'light', '313661.jpg'],
  ['spring-festival', 'dark', '314505.jpg'],
]
for (const [skin, base, file] of MATRIX) {
  const r = await open('', { base, skin })
  await shot(`05-matrix-${skin}-${base}-1280`)
  check(`矩阵 ${skin}/${base}：--login-bg-image 指向 ${file}`, r.bgImageVar.includes(file), true)
  check(`矩阵 ${skin}/${base}：背景层用该图`, r.bgImage.includes(file), true)
  check(`矩阵 ${skin}/${base}：主题属性生效`, [r.theme, r.skin], [base, skin])
}

// ---------------- 6. 透明度 0 / 50 / 100：线性变化，卡片内容不受影响 ----------------
for (const opacity of [0, 50, 100]) {
  const r = await open('t12-opacity-' + opacity)
  const card = await evalJs(`(() => {
    const main = document.querySelector('main')
    const h1 = main ? main.querySelector('h1') : null
    return {
      cardBg: main ? getComputedStyle(main).backgroundColor : '',
      titleOpacity: h1 ? getComputedStyle(h1).opacity : '',
      titleText: h1 ? h1.textContent.trim() : '',
    }
  })()`)
  await shot(`06-opacity-${opacity}-1280`)
  console.log(`opacity ${opacity}:`, JSON.stringify({ bgOpacity: r.bgOpacity, ...card }))
  check(`透明度 ${opacity}：背景层 opacity`, Number(r.bgOpacity), opacity / 100)
  check(`透明度 ${opacity}：卡片内容不受影响`, [card.titleOpacity, card.titleText.length > 0], ['1', true])
}

// ---------------- 7. 平台自定义图优先于主题图 ----------------
const assets = await open('t12-photo-assets', { base: 'dark' })
await shot('07-platform-assets-dark-1280')
console.log('assets:', JSON.stringify(assets))
check('平台深色图优先', assets.bgImage.includes('314496.jpg'), true)
check('平台图不误用浅色', assets.bgImage.includes('313664.jpg'), false)

// ---------------- 8. Chromium 103 降级：样式表结构断言 ----------------
// @supports 在 CSS 解析期求值，改 JS 的 CSS.supports 不影响已解析规则。
// 正确验证：顶层 .sso-login-card 规则必须是 rgba（不依赖任何 @supports），
// color-mix 只允许出现在 @supports 块内。真机 Chromium 103 不支持 color-mix，
// 会跳过 @supports 块，落到顶层 rgba —— 因此结构成立即等价于降级可用。
await open('')
const rules = await evalJs(`(() => {
  const out = { topLevel: [], insideSupports: [], supportsConditions: [] }
  const walk = (list, inside) => {
    for (const rule of list) {
      if (rule.type === CSSRule.STYLE_RULE) {
        const sel = rule.selectorText || ''
        if (!sel.includes('.sso-login-card')) continue
        const bg = rule.style.getPropertyValue('background') || rule.style.background || ''
        ;(inside ? out.insideSupports : out.topLevel).push({ sel, bg })
      } else if (rule.type === CSSRule.SUPPORTS_RULE) {
        out.supportsConditions.push(rule.conditionText || '')
        walk(rule.cssRules, true)
      } else if (rule.cssRules) {
        walk(rule.cssRules, inside)
      }
    }
  }
  for (const sheet of document.styleSheets) {
    try { walk(sheet.cssRules, false) } catch { /* 跨域表跳过 */ }
  }
  return out
})()`)
console.log('card rules:', JSON.stringify(rules, null, 1))
check('降级：顶层有 .sso-login-card 规则', rules.topLevel.length >= 2, true)
check('降级：顶层规则是 rgba（不依赖 color-mix）',
  rules.topLevel.every(r => /rgba?\(/.test(r.bg) && !/color-mix/.test(r.bg)), true)
check('降级：color-mix 只在 @supports 内',
  rules.insideSupports.length >= 2 && rules.insideSupports.every(r => /color-mix/.test(r.bg)), true)
check('降级：@supports 条件含 color-mix 能力探测',
  rules.supportsConditions.some(c => /color-mix/.test(c)), true)
const degradedShot = await evalJs(probe)
await shot('08-chromium103-fallback-1280')
check('降级：当前渲染卡片非全透明', degradedShot.cardBg === 'rgba(0, 0, 0, 0)', false)

// ---------------- 9. 移动端 360×766 无溢出 ----------------
await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 766, deviceScaleFactor: 1, mobile: true })
const mobile = await open('')
await shot('09-mobile-360x766-light')
console.log('mobile:', JSON.stringify(mobile))
check('360×766：无横向溢出', mobile.scrollW, mobile.innerW)
check('360×766：背景仍是照片', /^url\("/.test(mobile.bgImage), true)

console.log('\n' + pass + ' passed, ' + fail + ' failed')
process.exit(fail ? 1 : 0)
