import { connect } from '../pages/cdp.mjs'
import fs from 'node:fs'
import path from 'node:path'

/**
 * M1 Keystone 像素差异报告（零依赖）。
 *
 * 用法：
 *   node tests/keystone/diff.mjs
 *   BEFORE=docs/reports/assets/M1-keystone/before AFTER=docs/reports/assets/M1-keystone/after \
 *     DIFF_OUT=docs/reports/assets/M1-keystone/diff node tests/keystone/diff.mjs
 *
 * 产物：<DIFF_OUT>/<name>.png —— after 压暗后的底图上把差异像素涂成品红。
 *
 * 为什么在浏览器里解码：本机 npm registry 受限，不引入 pngjs / pixelmatch / sharp。
 * CDP 里把 PNG 以 data: URL 交给 <img>，画到 canvas 后用 getImageData 逐像素比较，
 * 差异图再由 canvas.toDataURL('image/png') 交回 Node 落盘。
 *
 * 判定口径：
 *   diffPx      |Δr|+|Δg|+|Δb| > 24 的像素数（明显差异）
 *   anyDiffPx   任一通道 >0 的像素数（含 1/255 抗锯齿抖动，用来观察噪声量级）
 *   maxΔ        全图任一通道的最大绝对差（0-255）
 *
 * 这是报告不是门禁：有差异、缺文件都不影响退出码（始终 0）。
 */
const ROOT = 'docs/reports/assets/M1-keystone'
const BEFORE = process.env.BEFORE || `${ROOT}/before`
const AFTER = process.env.AFTER || `${ROOT}/after`
const DIFF_OUT = process.env.DIFF_OUT || `${ROOT}/diff`

// connect() 不暴露底层 WebSocket，而它开着就会让事件循环常驻；捕获后在收尾处 close，
// 才能靠 exitCode 让进程自然退出（process.exit() 在 Windows 管道重定向下可能截断 stdout）。
const NativeWebSocket = globalThis.WebSocket
let cdpSocket = null
globalThis.WebSocket = class extends NativeWebSocket {
  constructor(...args) {
    super(...args)
    cdpSocket = this
  }
}
const { send, evalJs, goto } = await connect()
globalThis.WebSocket = NativeWebSocket

// 空白 canvas 页：data: URL 文档不依赖 dev server，也不会被业务样式影响。
await goto('data:text/html;charset=utf-8,' + encodeURIComponent('<!doctype html><meta charset="utf-8"><title>keystone-diff</title><body></body>'), { settle: 100 })

// 页面内比较函数。以字符串形式注入（参数是两张 PNG 的 base64）。
// data: URL 的图片不污染 canvas，getImageData 可直接读。
const COMPARE_SRC = `async (aB64, bB64) => {
  const load = src => new Promise((res, rej) => {
    const im = new Image()
    im.onload = () => res(im)
    im.onerror = () => rej(new Error('image decode failed'))
    im.src = 'data:image/png;base64,' + src
  })
  const [A, B] = await Promise.all([load(aB64), load(bB64)])
  const w = Math.min(A.naturalWidth, B.naturalWidth)
  const h = Math.min(A.naturalHeight, B.naturalHeight)
  if (!w || !h) throw new Error('empty image')
  const ctxA = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  ctxA.canvas.width = w; ctxA.canvas.height = h
  ctxA.drawImage(A, 0, 0)
  const ctxB = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  ctxB.canvas.width = w; ctxB.canvas.height = h
  ctxB.drawImage(B, 0, 0)
  const da = ctxA.getImageData(0, 0, w, h).data
  const db = ctxB.getImageData(0, 0, w, h).data

  const vis = ctxB.createImageData(w, h)
  const vd = vis.data
  let diffPx = 0, anyDiffPx = 0
  let maxDelta = 0, maxR = 0, maxG = 0, maxB = 0
  for (let i = 0; i < da.length; i += 4) {
    const dr = da[i] > db[i] ? da[i] - db[i] : db[i] - da[i]
    const dg = da[i + 1] > db[i + 1] ? da[i + 1] - db[i + 1] : db[i + 1] - da[i + 1]
    const dbl = da[i + 2] > db[i + 2] ? da[i + 2] - db[i + 2] : db[i + 2] - da[i + 2]
    if (dr > maxR) maxR = dr
    if (dg > maxG) maxG = dg
    if (dbl > maxB) maxB = dbl
    const sum = dr + dg + dbl
    if (sum > maxDelta) maxDelta = sum
    // 底图：after 压到 35% 亮度，差异像素覆盖成品红
    if (sum > 24) {
      diffPx++
      vd[i] = 255; vd[i + 1] = 0; vd[i + 2] = 255; vd[i + 3] = 255
    } else {
      vd[i] = db[i] * 0.35; vd[i + 1] = db[i + 1] * 0.35; vd[i + 2] = db[i + 2] * 0.35; vd[i + 3] = 255
    }
    if (sum > 0) anyDiffPx++
  }
  const out = document.createElement('canvas')
  out.width = w; out.height = h
  out.getContext('2d').putImageData(vis, 0, 0)
  return {
    w, h,
    aw: A.naturalWidth, ah: A.naturalHeight,
    bw: B.naturalWidth, bh: B.naturalHeight,
    total: w * h,
    diffPx, anyDiffPx,
    maxDelta, maxR, maxG, maxB,
    dataUrl: out.toDataURL('image/png'),
  }
}`

const readDir = dir => new Set(fs.readdirSync(dir).filter(f => f.toLowerCase().endsWith('.png')))
const listBefore = readDir(BEFORE)
const listAfter = readDir(AFTER)
const names = [...new Set([...listBefore, ...listAfter])].sort()
fs.mkdirSync(DIFF_OUT, { recursive: true })

const rows = []
const nameW = Math.max(4, ...names.map(n => n.length))

console.log(`before: ${BEFORE} (${listBefore.size} png)`)
console.log(`after:  ${AFTER} (${listAfter.size} png)`)
console.log(`diff:   ${DIFF_OUT}`)
console.log(`${'name'.padEnd(nameW)}  ${'diffPx'.padStart(8)}  ${'diffPct'.padStart(8)}  ${'maxΔ'.padStart(5)}  ${'anyDiffPx'.padStart(9)}`)

for (const name of names) {
  if (!listBefore.has(name) || !listAfter.has(name)) {
    console.log(`SKIP ${name} (missing ${!listBefore.has(name) ? 'before' : 'after'})`)
    continue
  }
  const aB64 = fs.readFileSync(path.join(BEFORE, name)).toString('base64')
  const bB64 = fs.readFileSync(path.join(AFTER, name)).toString('base64')
  let r
  try {
    r = await evalJs(`(${COMPARE_SRC})(${JSON.stringify(aB64)}, ${JSON.stringify(bB64)})`)
  } catch (e) {
    console.log(`ERROR ${name} ${String(e.message || e).slice(0, 200)}`)
    continue
  }
  const pct = (r.diffPx / r.total) * 100
  fs.writeFileSync(path.join(DIFF_OUT, name), Buffer.from(r.dataUrl.slice(r.dataUrl.indexOf(',') + 1), 'base64'))
  const row = { name, ...r, pct }
  rows.push(row)
  const dim = r.aw !== r.bw || r.ah !== r.bh ? `  [size ${r.aw}x${r.ah} vs ${r.bw}x${r.bh}]` : ''
  console.log(
    `${name.padEnd(nameW)}  ${String(r.diffPx).padStart(8)}  ${(pct.toFixed(2) + '%').padStart(8)}  ${String(r.maxDelta).padStart(5)}  ${String(r.anyDiffPx).padStart(9)}${dim}`,
  )
}

// —— 汇总 ——
const sorted = [...rows].sort((a, b) => b.pct - a.pct)
const light = rows.filter(r => r.name.includes('-light-'))
const dark = rows.filter(r => r.name.includes('-dark-'))
const avg = arr => arr.length ? arr.reduce((s, r) => s + r.pct, 0) / arr.length : 0
const maxOf = arr => arr.length ? arr.reduce((m, r) => (r.pct > m.pct ? r : m), arr[0]) : null
const minOf = arr => arr.length ? arr.reduce((m, r) => (r.pct < m.pct ? r : m), arr[0]) : null

console.log('')
console.log('summary:')
console.log(`  pairs: ${rows.length}  skipped: ${names.length - rows.length}  totalDiffPx: ${rows.reduce((s, r) => s + r.diffPx, 0)}`)
console.log(`  avg diffPct: ${avg(rows).toFixed(2)}%`)
if (dark.length) {
  const mx = maxOf(dark), mn = minOf(dark)
  console.log(`  dark  (${dark.length}): avg ${avg(dark).toFixed(2)}%  max ${mx.name} ${mx.pct.toFixed(2)}%  min ${mn.name} ${mn.pct.toFixed(2)}%`)
}
if (light.length) {
  const mx = maxOf(light), mn = minOf(light)
  console.log(`  light (${light.length}): avg ${avg(light).toFixed(2)}%  max ${mx.name} ${mx.pct.toFixed(2)}%  min ${mn.name} ${mn.pct.toFixed(2)}%`)
}
if (sorted.length) {
  console.log(`  worst: ${sorted[0].name} ${sorted[0].pct.toFixed(2)}% (maxΔ ${sorted[0].maxDelta})`)
  console.log(`  best:  ${sorted[sorted.length - 1].name} ${sorted[sorted.length - 1].pct.toFixed(2)}% (maxΔ ${sorted[sorted.length - 1].maxDelta})`)
}
// 异常提示：light 预期只有边框/阴影级别的极小差异；dark 预期明显。
const loudLight = light.filter(r => r.pct > 5)
const silentDark = dark.filter(r => r.pct === 0)
if (loudLight.length) console.log(`  ANOMALY light >5%: ${loudLight.map(r => `${r.name} ${r.pct.toFixed(2)}%`).join(', ')}`)
if (silentDark.length) console.log(`  ANOMALY dark ==0%: ${silentDark.map(r => r.name).join(', ')}`)
const quiet = rows.filter(r => r.pct > 0 && r.pct < 2)
if (quiet.length) console.log(`  note: ${quiet.length} 对差异 <2%（量级接近抗锯齿抖动；是否噪声需另抓一次对照图验证，本行不计入断言）`)
process.exitCode = 0
cdpSocket?.close()
