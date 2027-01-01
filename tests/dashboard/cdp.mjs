import fs from 'node:fs'

/**
 * 页面内表达式：取应用**实际加载**的 themeStore 模块 URL。
 *
 * 不能用 '/src/themes/themeStore.ts' 硬编码：Vite 在 dev 下把项目内的模块解析成
 * '/@fs/<绝对路径>'，与 '/src/...' 是两个不同的 URL，因而产生**两个独立的模块实例**。
 * 用错 URL 时 setSkin() 只改测试自己的实例，组件订阅的那个纹丝不动——
 * 表象是「切皮肤图表不重绘」，实际产品代码没问题（T10 排查确认）。
 */
export const THEME_STORE_URL = `(performance.getEntriesByType('resource').map(e => e.name).filter(n => n.indexOf('themes/themeStore.ts') >= 0)[0] || '/src/themes/themeStore.ts')`

export async function connect(port = 9333) {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  const page = list.find(t => t.type === 'page')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
  let id = 0
  const pending = new Map()
  const handlers = new Set()
  ws.onmessage = e => {
    const m = JSON.parse(e.data)
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return }
    for (const fn of handlers) fn(m)
  }
  const send = (method, params = {}) => {
    const mid = ++id
    ws.send(JSON.stringify({ id: mid, method, params }))
    return new Promise(r => pending.set(mid, r))
  }
  const evalJs = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600))
    return r.result?.result?.value
  }
  const waitLoad = (timeout = 20000) => new Promise((resolve, reject) => {
    const t = setTimeout(() => { handlers.delete(fn); reject(new Error('load timeout')) }, timeout)
    const fn = m => { if (m.method === 'Page.loadEventFired') { clearTimeout(t); handlers.delete(fn); resolve() } }
    handlers.add(fn)
  })
  const goto = async (url, { settle = 900 } = {}) => {
    const loaded = waitLoad()
    await send('Page.navigate', { url })
    await loaded
    await new Promise(r => setTimeout(r, settle))
  }
  await send('Page.enable')
  await send('Runtime.enable')
  return { send, evalJs, goto, handlers, waitLoad }
}

export function makeStubs(cfg) {
  return async (m, send) => {
    if (m.method !== 'Fetch.requestPaused') return false
    const { requestId, request } = m.params
    const url = request.url
    const body = cfg.route(url, request)
    if (body === undefined) {
      await send('Fetch.continueRequest', { requestId })
      return true
    }
    await send('Fetch.fulfillRequest', {
      requestId,
      responseCode: body.status ?? 200,
      responseHeaders: [{ name: 'content-type', value: 'application/json' }],
      body: Buffer.from(typeof body.body === 'string' ? body.body : JSON.stringify(body.body)).toString('base64'),
    })
    return true
  }
}

export function pngSize(file) {
  const b = fs.readFileSync(file)
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), bytes: b.length }
}
