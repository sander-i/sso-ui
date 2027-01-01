import { connect } from './cdp.mjs'

/**
 * T10.1 任务 2：低版本 WebView 降级提示回归。
 *
 * 模拟 Chromium < 111（CSS.supports 恒 false），断言：
 * - 桌面端弹出 .el-message 且文案含「版本较低」并列出三项缺失能力；
 * - sessionStorage 去重生效：同一标签页二次进入不再弹；
 * - 清掉标记后能再弹；
 * - 手机端（UA 或 /app/login）不提示：终端用户无法自行升级系统 WebView。
 *
 * 前置：sso-ui dev 运行中（默认 8690）；headless Chrome 开着 CDP（默认 9333）。
 */
const BASE = process.env.BASE || 'http://127.0.0.1:8690'
const CDP_PORT = Number(process.env.CDP_PORT || 9333)
const { send, evalJs, goto } = await connect(CDP_PORT)

const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 10; MI 8 Build/QKQ1.190828.002; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/78.0.3904.108 Mobile Safari/537.36'
await send('Emulation.setUserAgentOverride', { userAgent: DESKTOP_UA })

// 上一次运行（或同会话的其他测试）可能已写入去重标记，先清掉，保证首次进入必弹
await goto(BASE + '/login', { settle: 800 })
await evalJs(`sessionStorage.removeItem('sso-capability-warned')`)

const STUB = `(() => {
  // 覆盖 CSS.supports，模拟 Chromium < 111
  CSS.supports = function () { return false }
})()`

// 在页面任何脚本之前注入
const { result: scriptId } = await send('Page.addScriptToEvaluateOnNewDocument', { source: STUB })

const probe = `(async () => {
  await new Promise(r => setTimeout(r, 2500))
  const msgs = [...document.querySelectorAll('.el-message')]
  return {
    count: msgs.length,
    texts: msgs.map(m => (m.textContent || '').trim()),
    warnedFlag: (() => { try { return sessionStorage.getItem('sso-capability-warned') } catch { return 'ERR' } })(),
    supportsStubbed: CSS.supports('container-type: inline-size'),
  }
})()`

// 第一次进入
await goto(BASE + '/login', { settle: 1200 })
const first = await evalJs(probe)
console.log('first visit:', JSON.stringify(first, null, 1))

// 同一标签页内再次导航（sessionStorage 保留）
await goto(BASE + '/login?again=1', { settle: 1200 })
const second = await evalJs(`(async () => {
  await new Promise(r => setTimeout(r, 2500))
  return { count: document.querySelectorAll('.el-message').length, flag: sessionStorage.getItem('sso-capability-warned') }
})()`)
console.log('second visit:', JSON.stringify(second, null, 1))

// 清 sessionStorage 后重进（应再弹一次）
await evalJs(`sessionStorage.removeItem('sso-capability-warned')`)
await goto(BASE + '/login?again=2', { settle: 1200 })
const third = await evalJs(probe)
console.log('after clear:', JSON.stringify(third, null, 1))

// 手机 UA：不提示（终端用户无法自行升级系统 WebView）
await evalJs(`sessionStorage.removeItem('sso-capability-warned')`)
await send('Emulation.setUserAgentOverride', { userAgent: MOBILE_UA })
await goto(BASE + '/app/login', { settle: 2500 })
const mobile = await evalJs(`(() => ({
  count: document.querySelectorAll('.el-message').length,
  flag: sessionStorage.getItem('sso-capability-warned'),
  supportsStubbed: CSS.supports('container-type: inline-size'),
}))()`)
console.log('mobile /app/login:', JSON.stringify(mobile, null, 1))
await send('Emulation.setUserAgentOverride', { userAgent: DESKTOP_UA })

// 移除注入脚本，恢复真实环境
await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptId })

let pass = 0, fail = 0
const check = (n, a, e) => {
  const A = JSON.stringify(a), E = JSON.stringify(e)
  if (A === E) { pass++; console.log('PASS', n) }
  else { fail++; console.log('FAIL', n, '| got', A, '| want', E) }
}
check('低版本时弹出提示', first.count >= 1, true)
check('文案含「版本较低」', first.texts.some(t => t.includes('版本较低')), true)
check('文案列出缺失能力', first.texts.some(t => t.includes('容器查询') && t.includes('颜色混合') && t.includes('动态视口高度')), true)
check('第一次已写入去重标记', first.warnedFlag, '1')
check('同标签页二次进入不再弹', second.count, 0)
check('清标记后再次弹出', third.count >= 1, true)
check('手机端 /app/login 不提示', mobile.count, 0)
check('手机端不写入去重标记', mobile.flag, null)
check('手机端探针确实处于低版本模拟下（防假阳性）', mobile.supportsStubbed, false)

console.log('\n' + pass + ' passed, ' + fail + ' failed')
process.exit(fail ? 1 : 0)
