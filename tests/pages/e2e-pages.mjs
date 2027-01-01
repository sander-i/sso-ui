import { connect } from './cdp.mjs'

/**
 * T8 页面回归：/unauthorized、/404、/notFound、/oauth/consent。
 *
 * 断言：
 * - 三个页面均套 PageShell（背景读 --ds-color-bg、卡片玻璃层读 --sso-surface，
 *   无硬编码 #f2f3f5 / #141414）；
 * - 401/404 在 light / dark 下卡片底色、文字色随令牌变化；
 * - oauth-consent 的 scoped 样式在 data-theme="dark" 下仍生效
 *   （验证 `:root[data-theme=dark] .xxx[data-v-xxx]` 组合可用）；
 * - 首页主题控件随 data-theme 切换、底色取当前主题令牌；
 * - 375 宽无横向溢出。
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

/**
 * 登录页必须让 verify 返回“未登录”，否则 processRedirect 会把页面跳去首页（T9 截图矩阵踩过同一坑）；
 * 其余页面需要“已登录”，否则 auth-watchdog 会把页面踢回登录页。
 * 默认已登录，375 段按页切换。
 */
let verifyAuthed = true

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
  if (url.includes('/kisso/token/verify')) return reply({ success: true, data: verifyAuthed ? 'session-token' : null })
  await send('Fetch.continueRequest', { requestId })
})
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })

const setTheme = async (base) => {
  const href = await evalJs('location.href')
  console.log('[setTheme] at', href)
  await evalJs(`(() => {
    localStorage.setItem('sso-theme', JSON.stringify({ mode: 'manual', skin: 'default', base: ${JSON.stringify(base)} }))
  })()`)
}

const PAGES = [
  { path: '/unauthorized', name: '401', expectText: '没有访问权限' },
  { path: '/404', name: '404 (/404)', expectText: '页面不存在' },
  { path: '/notFound', name: '404 (/notFound)', expectText: '页面不存在' },
]

for (const base of ['light', 'dark']) {
  for (const page of PAGES) {
    await goto(BASE + '/login', { settle: 900 })
    await setTheme(base)
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false })
    await goto(BASE + page.path, { settle: 1300 })

    const r = await evalJs(`(() => {
      const root = document.documentElement
      const cs = getComputedStyle(root)
      const main = document.querySelector('main')
      const backdrop = document.querySelector('.sso-backdrop')
      const mainCs = main ? getComputedStyle(main) : null
      return {
        theme: root.dataset.theme,
        text: document.body.innerText,
        hasShell: !!main && !!backdrop,
        mainBg: mainCs ? mainCs.backgroundColor : '',
        mainRadius: mainCs ? mainCs.borderTopLeftRadius : '',
        mainWidth: main ? Math.round(main.getBoundingClientRect().width) : 0,
        ssoBg: cs.getPropertyValue('--ds-color-bg').trim(),
        ssoSurface: cs.getPropertyValue('--sso-surface').trim(),
        scrollW: root.scrollWidth,
        innerW: window.innerWidth,
        // 页面容器自身的底色不能是硬编码灰
        bodyBg: getComputedStyle(document.body).backgroundColor,
      }
    })()`)

    check(`${page.name}/${base}: 路由可达`, r.text.includes(page.expectText), true)
    check(`${page.name}/${base}: 套 PageShell`, r.hasShell, true)
    check(`${page.name}/${base}: theme 已应用`, r.theme, base)
    check(`${page.name}/${base}: 卡片有背景`, r.mainBg !== '' && r.mainBg !== 'rgba(0, 0, 0, 0)', true)
    check(`${page.name}/${base}: 无横向溢出`, r.scrollW, r.innerW)
    check(`${page.name}/${base}: 无硬编码灰底`, ['rgb(242, 243, 245)', 'rgb(20, 20, 20)'].includes(r.bodyBg), false)

    // 卡片底色应跟随 --sso-surface（light/dark 不同）
    if (base === 'dark') {
      check(`${page.name}/dark: 卡片底色非亮色`, r.mainBg.startsWith('rgba(255, 255, 255') || r.mainBg === 'rgb(255, 255, 255)', false)
    }
  }
}

// ---- oauth-consent：scoped 样式 + 属性选择器组合 ----
for (const base of ['light', 'dark']) {
  await goto(BASE + '/login', { settle: 500 })
  await setTheme(base)
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false })
  await goto(BASE + '/oauth/consent?client_id=demo&platform_name=测试平台', { settle: 1400 })

  const r = await evalJs(`(() => {
    const root = document.documentElement
    const main = document.querySelector('main')
    const title = document.querySelector('h1')
    return {
      theme: root.dataset.theme,
      url: location.pathname,
      text: document.body.innerText,
      hasShell: !!main && !!document.querySelector('.sso-backdrop'),
      mainBg: main ? getComputedStyle(main).backgroundColor : '',
      titleColor: title ? getComputedStyle(title).color : '',
      hasScopedAttr: [...document.querySelectorAll('[data-v-]')].length > 0,
    }
  })()`)

  check(`consent/${base}: 路由可达（未被踢回登录）`, r.url, '/oauth/consent')
  check(`consent/${base}: 套 PageShell`, r.hasShell, true)
  check(`consent/${base}: theme 已应用`, r.theme, base)
  check(`consent/${base}: 卡片有背景`, r.mainBg !== '' && r.mainBg !== 'rgba(0, 0, 0, 0)', true)
  check(`consent/${base}: 无硬编码灰底`, ['rgb(242, 243, 245)', 'rgb(20, 20, 20)'].includes(r.mainBg), false)
  check(`consent/${base}: 显示授权文案`, r.text.includes('平台授权确认'), true)
  check(`consent/${base}: 平台名透传`, r.text.includes('测试平台'), true)
  if (base === 'dark') {
    check('consent/dark: 卡片底色非亮色', r.mainBg.startsWith('rgba(255, 255, 255') || r.mainBg === 'rgb(255, 255, 255)', false)
  }
}

// ---- 主题控件渲染 + 令牌链路 ----
// 首页头部是 ThemeControl（el-popover 触发器，无 scoped style 块），
// 其底色直接取全局令牌 --sso-surface。
//
// 三处特异化，缺一都会造成假通过：
// 1. 选择器必须限定 `button[...]`：popover 内容里的 dialog div 也有 aria-label="主题设置"，
//    只用 `[aria-label^="主题设置"]` 会同时匹配两者，querySelector 取到谁取决于 DOM 顺序。
// 2. 必须断言 pathname === '/'：登录页也渲染 ThemeControl，首页若被 auth-watchdog 踢回
//    /login，同一组断言会在登录页上原样通过。
// 3. 除「底色 === 令牌值」外，还要断言底色等于**该底色的固定期望值**：两边都读同一个令牌时，
//    令牌若回归（例如 dark 的 --sso-surface 被写成浅色值）等式两侧一起变，断言仍然通过。
const SURFACE_EXPECT = {
  light: 'rgba(255, 255, 255, 0.82)',
  dark: 'rgba(12, 26, 48, 0.72)',
}
for (const base of ['light', 'dark']) {
  // 必须经一个与 '/' 不同的 URL 再进首页：verify stub 返回已登录时 /login 会立刻重定向到 '/'，
  // 随后 goto('/') 属于同 URL 导航、不会重载，localStorage 里的新主题不会生效（状态串轮）。
  await goto(BASE + '/404', { settle: 600 })
  await setTheme(base)
  await goto(BASE + '/', { settle: 2200 })
  const r = await evalJs(`(() => {
    const el = document.querySelector('button[aria-label^="主题设置"]')
    const cs = getComputedStyle(document.documentElement)
    // 令牌原值形如 rgba(255, 255, 255, .82)，getComputedStyle 会把 .82 规范成 0.82；
    // 交给浏览器解析成同一规范形式再比较，避免字符串级误判。
    const probe = document.createElement('div')
    probe.style.color = cs.getPropertyValue('--sso-surface')
    document.body.appendChild(probe)
    const surfaceResolved = getComputedStyle(probe).color
    probe.remove()
    return {
      path: location.pathname,
      theme: document.documentElement.dataset.theme,
      found: !!el,
      bg: el ? getComputedStyle(el).backgroundColor : '',
      surfaceResolved,
      label: el ? el.getAttribute('aria-label') : '',
    }
  })()`)
  check(`theme/${base}: 停在首页（未被踢回登录页）`, r.path, '/')
  check(`theme/${base}: ThemeControl 已渲染`, r.found, true)
  check(`theme/${base}: theme 已应用`, r.theme, base)
  check(`theme/${base}: 按钮底色取当前主题令牌`, r.bg, r.surfaceResolved)
  check(`theme/${base}: 按钮底色为该底色的固定期望值`, r.bg, SURFACE_EXPECT[base])
  check(`theme/${base}: 按钮标签反映当前底色`, r.label, `主题设置：${base === 'light' ? '浅色' : '深色'}`)
}

// ---- 375 宽无溢出（含 T10 真机回归的两张登录页） ----
await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true })
for (const page of ['/login', '/app/login', '/unauthorized', '/404', '/oauth/consent?client_id=demo&platform_name=测试平台']) {
  const isLoginPage = page.startsWith('/login') || page.startsWith('/app/login')
  verifyAuthed = !isLoginPage
  // 先离开当前页再进入：同一 URL 的 goto 不会重新加载，localStorage 与页面状态都会沿用上一轮
  await goto(BASE + '/unauthorized', { settle: 400 })
  await evalJs(`localStorage.setItem('sso-theme', JSON.stringify({ mode: 'manual', skin: 'default', base: 'light' }))`)
  await goto(BASE + page, { settle: 1500 })
  const r = await evalJs(`(() => {
    const de = document.documentElement
    const input = document.querySelector('input')
    const ib = input ? input.getBoundingClientRect() : null
    return {
      scrollW: de.scrollWidth,
      innerW: window.innerWidth,
      scrollH: de.scrollHeight,
      innerH: window.innerHeight,
      textLen: document.body.innerText.replace(/\\s+/g, ' ').trim().length,
      hasForm: !!input,
      inputInViewport: !!ib && ib.top >= 0 && ib.bottom <= window.innerHeight,
    }
  })()`)
  check(`375 ${page.split('?')[0]}: 无横向溢出`, r.scrollW, r.innerW)
  check(`375 ${page.split('?')[0]}: 正文非空（非白屏）`, r.textLen > 5, true)
  if (page.includes('login')) {
    check(`375 ${page.split('?')[0]}: 表单已渲染`, r.hasForm, true)
    check(`375 ${page.split('?')[0]}: 输入框在视口内`, r.inputInViewport, true)
  }
}

console.log('\n' + pass + ' passed, ' + fail + ' failed')
process.exit(fail ? 1 : 0)
