import { connect } from './cdp.mjs'
import fs from 'node:fs'

/**
 * T10.1 任务 5：guard-app 登录闭环回归（浏览器侧模拟 WebView）。
 *
 * 链路：/oauth/authorize → 302 /app/login → 真实键入账号密码 → 提交
 *       → 服务端签发 token → 302 guardapp://sso/callback?code=...
 *
 * 断言全部取自可证伪的事实：
 * - 页面侧：URL 落点、表单存在、无横向溢出、非白屏、输入值、按钮启用状态；
 * - 服务端侧：从 SSO 日志中解析出**本次新增的那一行**授权记录，
 *   逐字段核对回调地址 / 用户 / client_id（避免「日志总行数增加」这种伪证据）。
 *
 * 前置：
 * - sso-ui dev 运行中（BASE，默认 8690）
 * - sso-server 运行中（AUTHORIZE 指向 8443），日志写到 sso-server/run/stdout.log
 * - headless Chrome 开着 CDP（CDP_PORT，默认 9333）
 *   ⚠ 若该系统 Chrome 走系统代理，而 ProxyOverride 不含 sso.example.com，页面会得到 502。
 *   此时用 `--no-proxy-server` 另起一个实例并通过 CDP_PORT 指向它。
 * - 一个可用的 SSO 账号（SSO_ACCOUNT / SSO_PASSWORD）
 *   默认 e2eoauth2026 / Abcd1234（2026-10-22 通过 /sso/register 创建）
 *
 * 说明：guardapp:// 自定义协议在桌面 Chrome 里会被静默丢弃，
 * Fetch.requestPaused 与 Page.frameRequestedNavigation 都抓不到，
 * 因此回调证据只能取自服务端日志。
 */
const BASE = process.env.BASE || 'http://127.0.0.1:8690'
const SSO_ORIGIN = process.env.SSO_ORIGIN || 'http://sso.example.com:8443'
// 本机 sso-server 的日志实际写在 sso-server/run/stdout.log（启动 cwd 为 run/）；
// sso/sso-server.out.log 是更早的运行方式留下的陈旧文件，不再被写入。
const SSO_LOG = process.env.SSO_LOG || 'F:/project/openSource/sso/sso-server/run/stdout.log'
// CDP 端口：默认 9333。若该 Chrome 走了系统代理（ProxyOverride 不含 sso.example.com 时
// 会 502），改用 `--no-proxy-server` 启动的独立实例并通过 CDP_PORT 指定。
const CDP_PORT = Number(process.env.CDP_PORT || 9333)
const ACCOUNT = process.env.SSO_ACCOUNT || 'e2eoauth2026'
const PASSWORD = process.env.SSO_PASSWORD || 'Abcd1234'
const CLIENT_ID = process.env.SSO_CLIENT_ID || 'sso_58450d7a805f8da5'
const STATE = 't101state123456'

const AUTHORIZE = `${SSO_ORIGIN}/oauth/authorize?response_type=code`
  + `&client_id=${encodeURIComponent(CLIENT_ID)}`
  + `&redirect_uri=${encodeURIComponent('guardapp://sso/callback')}`
  + `&scope=${encodeURIComponent('openid profile offline_access')}`
  + `&state=${STATE}&nonce=t101nonce123456`
  + `&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&code_challenge_method=S256`

const { send, evalJs, handlers } = await connect(CDP_PORT)
handlers.add(async m => {
  if (m.method !== 'Fetch.requestPaused') return
  await send('Fetch.continueRequest', { requestId: m.params.requestId })
})
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })
await send('Page.enable')
await send('Network.enable')
// 已有会话 cookie 时 authorize 会直接回调、不再进登录页，必须先清
await send('Network.clearBrowserCookies').catch(() => {})
await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true })

/**
 * 读 SSO 日志里的授权回调行。
 * 日志是 GBK 编码，这里按 latin1 读再只匹配 ASCII 片段，避免解码问题。
 *
 * 过滤条件**只**按 `OAuthController` 取，不预先按 `guardapp://sso/callback` 过滤——
 * 否则「该记录回调地址为 guardapp://sso/callback」这条断言就成了恒真式
 * （能进入 newLines 的行必然已含该字符串，断言永远通过，不构成独立证据）。
 */
function authzLines() {
  if (!fs.existsSync(SSO_LOG))
    return []
  const text = fs.readFileSync(SSO_LOG).toString('latin1')
  return text.split(/\r?\n/).filter(l => l.includes('OAuthController'))
}

const beforeLines = authzLines()
console.log(`### 起始授权回调记录: ${beforeLines.length}`)
// 取证强度：本次测试的起始墙钟时间。授权成功行的时间戳必须晚于它，
// 否则只能说明「日志里有一条旧记录」，不能说明「这次登录产生了它」。
// 注意：这仍不能防「本地进程伪造一行匹配文本」，但能防「历史行被误当成本次结果」。
const runStartedAt = Date.now()

/** 从 `2026-10-22 09:27:19.254` 形式的日志行首取时间戳（毫秒）。取不到返回 NaN。 */
function lineTimeMs(line) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})\.(\d{3})/.exec(line)
  if (!m) return NaN
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], +m[7]).getTime()
}

// 从 about:blank 起，清掉上一次残留的页面与表单状态
await send('Page.navigate', { url: 'about:blank' })
await new Promise(r => setTimeout(r, 700))
await send('Page.navigate', { url: AUTHORIZE })
await new Promise(r => setTimeout(r, 5000))

const state = () => evalJs(`(() => {
  const de = document.documentElement
  return {
    url: location.href.slice(0, 120),
    hOverflow: de.scrollWidth > window.innerWidth,
    textLen: document.body.innerText.replace(/\\s+/g, ' ').trim().length,
    hasForm: !!document.querySelector('input'),
  }
})()`)

const s1 = await state()
console.log('### 1. landed:', JSON.stringify(s1))

/**
 * 真实键入：直接设 input.value 不会触发 Vue 的 v-model，
 * 登录按钮会一直 disabled，必须走 CDP 的鼠标聚焦 + 逐字符键盘事件。
 */
async function realType(index, text) {
  const box = await evalJs(`(() => {
    const el = [...document.querySelectorAll('input')][${index}]
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }
  })()`)
  if (!box)
    return false
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 })
  await new Promise(r => setTimeout(r, 200))
  for (const ch of text) {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', text: ch, unmodifiedText: ch, key: ch })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch })
    await new Promise(r => setTimeout(r, 30))
  }
  return true
}

await realType(0, ACCOUNT)
await realType(1, PASSWORD)
await new Promise(r => setTimeout(r, 500))

const before = await evalJs(`(() => {
  const ins = [...document.querySelectorAll('input')]
  const btn = [...document.querySelectorAll('button')].find(x => (x.textContent || '').trim() === '登录')
  const b = btn ? btn.getBoundingClientRect() : null
  return {
    vals: ins.slice(0, 2).map(i => i.value),
    btnDisabled: btn ? btn.disabled : null,
    box: b ? { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) } : null,
  }
})()`)
console.log('### 2. typed:', JSON.stringify(before))

if (before.box && !before.btnDisabled) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: before.box.x, y: before.box.y, button: 'left', clickCount: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: before.box.x, y: before.box.y, button: 'left', clickCount: 1 })
}

let newLines = []
for (let i = 0; i < 40; i++) {
  await new Promise(r => setTimeout(r, 250))
  // 只取「授权成功」行：OAuthController 还会写「未登录，跳转登录页：…/app/login?…」，
  // 那不是授权成功。两类行都是纯 ASCII 可区分——跳转行必含 `/app/login`，成功行不含。
  // 注意这里不做 `guardapp://sso/callback` 预过滤，否则下面那条回调地址断言就是恒真式。
  newLines = authzLines().slice(beforeLines.length).filter(l => !l.includes('/app/login'))
  if (newLines.length)
    break
}
console.log(`### 3. 本次新增授权回调记录: ${newLines.length}`)
if (newLines.length)
  console.log(`  ${newLines[0].slice(0, 200)}`)

// 页面可能已导航走；取不到状态时显式置 null，后面的断言会因此失败（不做恒真处理）
let last = null
try { last = await state() } catch { last = null }
console.log('### 4. final:', JSON.stringify(last))

let pass = 0, fail = 0
const check = (n, a, e) => {
  const A = JSON.stringify(a)
  const E = JSON.stringify(e)
  if (A === E) { pass++; console.log('PASS', n) }
  else { fail++; console.log('FAIL', n, '| got', A, '| want', E) }
}
check('授权页 302 到 /app/login', s1.url.includes('/app/login'), true)
check('app/login 有表单', s1.hasForm, true)
check('app/login 无横向溢出', s1.hOverflow, false)
check('app/login 非白屏', s1.textLen > 5, true)
check('输入框值正确', before.vals, [ACCOUNT, PASSWORD])
check('登录按钮已启用', before.btnDisabled, false)
check('本次登录新增授权回调记录', newLines.length >= 1, true)
check('该记录时间戳晚于本次测试开始（非历史行）', newLines.length > 0 && lineTimeMs(newLines[0]) >= runStartedAt, true)
check('该记录回调地址为 guardapp://sso/callback', newLines.length > 0 && newLines[0].includes('guardapp://sso/callback'), true)
check('该记录用户为本次登录账号', newLines.length > 0 && newLines[0].includes(ACCOUNT), true)
check('该记录客户端为 guard-app 的 client_id', newLines.length > 0 && newLines[0].includes(CLIENT_ID), true)
check('登录后页面无横向溢出（已取到页面状态）', last !== null && last.hOverflow === false, true)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
