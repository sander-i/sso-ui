import { connect } from './cdp.mjs'
import fs from 'node:fs'
import path from 'node:path'

/**
 * T12.1 补充截图：N2（移动端 dark photo）+ N3（平台资产 light）。
 *
 * 只截图 + 采样，不改任何代码。产物存 docs/reports/assets/T12/。
 * 前置：sso-ui dev 运行中（默认 8690）；headless Chrome 开着 CDP（默认 9333）。
 */
const BASE = process.env.BASE || 'http://127.0.0.1:8690'
const OUT = path.resolve('docs/reports/assets/T12')
const { send, evalJs, goto, handlers } = await connect()
fs.mkdirSync(OUT, { recursive: true })

/** 只 N3 需要定制化：light 背景用 qq.png（小、色差明显） */
const CUSTOM = {
  't121-assets-light': {
    version: 2,
    backgroundMode: 'photo',
    assets: { lightBackground: '/login/ice/qq.png' },
  },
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
    return reply({ success: true, code: '0', data: CUSTOM[id] ?? null })
  }
  if (url.includes('/kisso/token/verify')) return reply({ success: true, data: null })
  await send('Fetch.continueRequest', { requestId })
})
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })

let seq = 0

/** 唯一 query 强制重载，避免 themeStore 单例与定制化缓存跨用例残留 */
const open = async (clientId, { base, skin = 'default', settle = 1300 } = {}) => {
  seq += 1
  await goto(BASE + '/login?_t=' + seq, { settle: 350 })
  await evalJs(`(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith('sso-client-custom:')) localStorage.removeItem(k)
    localStorage.setItem('sso-theme', JSON.stringify({ mode: 'manual', skin: ${JSON.stringify(skin)}, base: ${JSON.stringify(base)} }))
  })()`)
  const q = new URLSearchParams({ _t: String(seq + 1000) })
  if (clientId) q.set('client_id', clientId)
  await goto(BASE + '/login?' + q.toString(), { settle })
  return evalJs(`(() => {
    const shell = document.querySelector('.relative.flex.flex-col')
    const bgLayer = shell ? shell.querySelector(':scope > div[aria-hidden="true"].absolute') : null
    const main = document.querySelector('main')
    const cs = bgLayer ? getComputedStyle(bgLayer) : null
    const ms = main ? getComputedStyle(main) : null
    return {
      theme: document.documentElement.dataset.theme,
      skin: document.documentElement.dataset.skin,
      bgImage: cs ? cs.backgroundImage : '',
      bgOpacity: cs ? cs.opacity : '',
      cardBg: ms ? ms.backgroundColor : '',
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      innerH: window.innerHeight,
    }
  })()`)
}

const shot = async name => {
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  const file = path.join(OUT, name + '.png')
  fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'))
  return file
}

// ---- N2：移动端 360×766 + dark + photo ----
await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 766, deviceScaleFactor: 1, mobile: true })
const n2 = await open('', { base: 'dark' })
const n2File = await shot('10-mobile-360x766-dark')
console.log('N2', n2File, JSON.stringify(n2))

// ---- N3：1280×900 + light + 平台 assets.lightBackground ----
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false })
const n3 = await open('t121-assets-light', { base: 'light' })
const n3File = await shot('11-platform-assets-light-1280')
console.log('N3', n3File, JSON.stringify(n3))

// 断言（不通过则非零退出，避免留下"凑出来的"截图）
let pass = 0, fail = 0
const check = (n, a, e) => {
  const A = JSON.stringify(a), E = JSON.stringify(e)
  if (A === E) { pass++; console.log('PASS', n) }
  else { fail++; console.log('FAIL', n, '| got', A, '| want', E) }
}
check('N2：dark 底色生效', n2.theme, 'dark')
check('N2：视口 360 宽无横向溢出', n2.scrollW, n2.innerW)
check('N2：背景是照片（url）', /^url\("/.test(n2.bgImage), true)
check('N3：light 底色生效', n3.theme, 'light')
check('N3：背景用平台图 qq.png（不是主题默认图）', n3.bgImage.includes('/login/ice/qq.png'), true)
check('N3：背景不含主题默认图', /313661|314505|national_day/.test(n3.bgImage), false)
check('N3：卡片半透明', /\/\s*0\.\d+\)|rgba?\(.*,\s*0\.\d+\)/.test(n3.cardBg), true)

console.log('\n' + pass + ' passed, ' + fail + ' failed')
process.exit(fail ? 1 : 0)
