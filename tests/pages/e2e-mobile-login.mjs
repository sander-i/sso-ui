import { connect } from './cdp.mjs'

/**
 * 手机端登录页布局回归。
 * 前置：sso-ui dev 运行中（BASE）；headless Chrome 开着 CDP（CDP_PORT）。
 */
const BASE = process.env.BASE || 'http://127.0.0.1:8690'
const CDP_PORT = Number(process.env.CDP_PORT || 9333)
const { send, evalJs, goto } = await connect(CDP_PORT)

const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

let pass = 0, fail = 0
const check = (n, a, e) => {
  const A = JSON.stringify(a), E = JSON.stringify(e)
  if (A === E) { pass++; console.log('PASS', n) }
  else { fail++; console.log('FAIL', n, '| got', A, '| want', E) }
}

await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 2, mobile: true })
await send('Emulation.setUserAgentOverride', { userAgent: MOBILE_UA })
await goto(BASE + '/app/login', { settle: 1500 })

const mobileLayout = await evalJs(`(() => {
  const banner = document.querySelector('[data-testid="login-banner"]')
  const card = document.querySelector('[data-testid="login-card"]')
  return {
    hasBanner: !!banner,
    bannerRect: banner ? (r => ({ top: r.top, bottom: r.bottom, height: r.height }))(banner.getBoundingClientRect()) : null,
    cardRect: card ? (r => ({ top: r.top }))(card.getBoundingClientRect()) : null,
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }
})()`)
console.log('mobile layout:', JSON.stringify(mobileLayout, null, 1))

check('手机端有 banner', mobileLayout.hasBanner, true)
check('卡片覆盖 banner 下缘（卡片 top < banner bottom）',
  mobileLayout.cardRect && mobileLayout.cardRect.top < mobileLayout.bannerRect.bottom, true)
check('手机端无横向溢出', mobileLayout.scrollWidth <= mobileLayout.innerWidth, true)

await send('Emulation.clearDeviceMetricsOverride')
await send('Emulation.setUserAgentOverride', { userAgent: DESKTOP_UA })
await goto(BASE + '/login', { settle: 1500 })
const desktopLayout = await evalJs(`(() => ({
  hasBanner: !!document.querySelector('[data-testid="login-banner"]'),
  hasTab: !!document.querySelector('[data-testid="login-tab-row"]'),
  hasLink: [...document.querySelectorAll('button')].some(b => (b.textContent||'').trim() === '前往注册'),
}))()`)
console.log('desktop layout:', JSON.stringify(desktopLayout))
check('桌面端无 banner（回归）', desktopLayout.hasBanner, false)
check('桌面端无 tab 行（回归）', desktopLayout.hasTab, false)
check('桌面端保留文字链（回归）', desktopLayout.hasLink, true)

// 回到手机端，验证图标 / 忘记密码 / tab
await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 2, mobile: true })
await send('Emulation.setUserAgentOverride', { userAgent: MOBILE_UA })
await goto(BASE + '/app/login', { settle: 1500 })

const mobileForm = await evalJs(`(() => {
  // /app/login 同时以 v-show 挂着注册表单（同样带 .sso-login-form），只统计可见的登录表单
  const inputs = [...document.querySelectorAll('.sso-login-form .el-input')].filter(i => i.offsetParent !== null)
  const prefixSvgs = inputs.map(i => !!i.querySelector('.el-input__prefix svg'))
  const forgot = [...document.querySelectorAll('button')].find(b => (b.textContent||'').trim() === '忘记密码')
  return { inputCount: inputs.length, prefixSvgs, hasForgot: !!forgot }
})()`)
console.log('mobile form:', JSON.stringify(mobileForm, null, 1))

check('登录表单有 2 个输入框', mobileForm.inputCount, 2)
check('两个输入框都有前缀图标', mobileForm.prefixSvgs, [true, true])
check('登录页有「忘记密码」', mobileForm.hasForgot, true)

// 注册表单容器存在（v-show 隐藏时仍在 DOM），字段可静态断言
const regForm = await evalJs(`(() => {
  const forms = [...document.querySelectorAll('.sso-login-form')]
  const placeholders = [...document.querySelectorAll('.sso-login-form input')].map(i => i.placeholder || '')
  return { formCount: forms.length, placeholders }
})()`)
console.log('register form fields:', JSON.stringify(regForm, null, 1))
check('页面存在两个表单（登录 + 注册）', regForm.formCount, 2)
check('注册表单有手机号字段', regForm.placeholders.some(p => p.includes('手机号')), true)
check('注册表单有邮箱字段', regForm.placeholders.some(p => p.includes('邮箱')), true)

// tab 行与切换
await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 2, mobile: true })
await send('Emulation.setUserAgentOverride', { userAgent: MOBILE_UA })
await goto(BASE + '/app/login', { settle: 1500 })

const tabRow = await evalJs(`(() => {
  const row = document.querySelector('[data-testid="login-tab-row"]')
  if (!row) return { found: false }
  const labels = [...row.querySelectorAll('button')].map(b => (b.textContent||'').trim())
  return { found: true, labels }
})()`)
console.log('tab row:', JSON.stringify(tabRow))
check('手机端有 tab 行', tabRow.found, true)
check('tab 为「登录」「注册」', tabRow.labels, ['登录', '注册'])

const afterSwitch = await evalJs(`(() => {
  const row = document.querySelector('[data-testid="login-tab-row"]')
  const regBtn = [...row.querySelectorAll('button')].find(b => (b.textContent||'').trim() === '注册')
  regBtn.click()
  return true
})()`)
await new Promise(r => setTimeout(r, 600))
const visibleForm = await evalJs(`(() => {
  const forms = [...document.querySelectorAll('.sso-login-form')]
  const visible = forms.filter(f => f.offsetParent !== null)
  return {
    visibleCount: visible.length,
    hasMobileInput: [...document.querySelectorAll('input')].some(i => (i.placeholder||'').includes('手机号')),
  }
})()`)
console.log('after switch to register:', JSON.stringify(visibleForm))
check('切到注册后仅一个表单可见', visibleForm.visibleCount, 1)
check('注册表单含手机号输入框', visibleForm.hasMobileInput, true)

// 忘记密码跳转
await goto(BASE + '/app/login', { settle: 1500 })
await evalJs(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => (x.textContent||'').trim() === '忘记密码')
  b && b.click()
})()`)
await new Promise(r => setTimeout(r, 800))
const resetPath = await evalJs(`location.pathname`)
console.log('after forgot click:', resetPath)
check('点忘记密码跳到重置页', resetPath, '/app/reset-password')

// 重置页结构
await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 2, mobile: true })
await send('Emulation.setUserAgentOverride', { userAgent: MOBILE_UA })
await goto(BASE + '/app/reset-password', { settle: 1500 })

const resetPage = await evalJs(`(() => {
  const placeholders = [...document.querySelectorAll('input')].map(i => i.placeholder || '')
  const btn = [...document.querySelectorAll('button')].find(b => (b.textContent||'').trim() === '重置密码')
  return {
    hasBanner: !!document.querySelector('[data-testid="login-banner"]'),
    placeholders,
    hasSubmit: !!btn,
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }
})()`)
console.log('reset page:', JSON.stringify(resetPage, null, 1))
check('重置页有 banner', resetPage.hasBanner, true)
check('重置页有用户名输入框', resetPage.placeholders.some(p => p.includes('用户名')), true)
check('重置页有手机号输入框', resetPage.placeholders.some(p => p.includes('手机号')), true)
check('重置页有邮箱输入框', resetPage.placeholders.some(p => p.includes('邮箱')), true)
check('重置页有新密码输入框', resetPage.placeholders.some(p => p.includes('新密码')), true)
check('重置页有确认密码输入框', resetPage.placeholders.some(p => p.includes('确认')), true)
check('重置页有提交按钮', resetPage.hasSubmit, true)
check('重置页无横向溢出', resetPage.scrollWidth <= resetPage.innerWidth, true)

// 看门狗回归：重置页是免登录页，停留超过一个轮询周期（10s）也不应被踢回登录页
await new Promise(r => setTimeout(r, 12000))
const resetPathAfterWait = await evalJs(`location.pathname`)
console.log('reset page after 12s:', resetPathAfterWait)
check('停留 12 秒后仍在重置页（看门狗不踢人）', resetPathAfterWait, '/app/reset-password')

console.log('\n' + pass + ' passed, ' + fail + ' failed')
process.exit(fail ? 1 : 0)
