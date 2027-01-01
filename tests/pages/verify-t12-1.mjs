import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import crypto from 'node:crypto'

/**
 * T12.1 证据校验：PNG 解码取像素 + sha256 去重。
 *
 * 无 pngjs 依赖，手写最小 PNG 解码（只支持本项目截图产出的 8-bit RGB/RGBA 非隔行）。
 */
const DIR = path.resolve('docs/reports/assets/T12')

/** 解 PNG → { width, height, get(x,y) → [r,g,b,a] } */
function decodePng(buf) {
  let pos = 8 // 跳过签名
  let width = 0, height = 0, bitDepth = 0, colorType = 0, interlace = 0
  const idat = []
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos)
    const type = buf.toString('ascii', pos + 4, pos + 8)
    const data = buf.subarray(pos + 8, pos + 8 + len)
    if (type === 'IHDR') {
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      bitDepth = data[8]
      colorType = data[9]
      interlace = data[12]
    } else if (type === 'IDAT') {
      idat.push(data)
    } else if (type === 'IEND') {
      break
    }
    pos += 12 + len
  }
  if (bitDepth !== 8) throw new Error('只支持 8-bit：' + bitDepth)
  if (interlace !== 0) throw new Error('不支持隔行扫描')
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 0 ? 1 : 0
  if (!channels) throw new Error('不支持 colorType：' + colorType)

  const raw = zlib.inflateSync(Buffer.concat(idat))
  const stride = width * channels
  const out = Buffer.alloc(height * stride)
  let rp = 0
  for (let y = 0; y < height; y += 1) {
    const filter = raw[rp]
    rp += 1
    const rowStart = y * stride
    const prevStart = (y - 1) * stride
    for (let x = 0; x < stride; x += 1) {
      const cur = raw[rp + x]
      const a = x >= channels ? out[rowStart + x - channels] : 0
      const b = y > 0 ? out[prevStart + x] : 0
      const c = y > 0 && x >= channels ? out[prevStart + x - channels] : 0
      let v
      switch (filter) {
        case 0: v = cur; break
        case 1: v = cur + a; break
        case 2: v = cur + b; break
        case 3: v = cur + ((a + b) >> 1); break
        case 4: {
          const p = a + b - c
          const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c)
          v = cur + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)
          break
        }
        default: throw new Error('未知 filter：' + filter)
      }
      out[rowStart + x] = v & 0xff
    }
    rp += stride
  }
  const get = (x, y) => {
    const i = y * stride + x * channels
    return channels === 4
      ? [out[i], out[i + 1], out[i + 2], out[i + 3]]
      : channels === 3
        ? [out[i], out[i + 1], out[i + 2], 255]
        : [out[i], out[i], out[i], 255]
  }
  return { width, height, get }
}

const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')

const files = fs.readdirSync(DIR).filter(f => f.endsWith('.png')).sort()
const hashes = new Map()
for (const f of files) hashes.set(f, sha(path.join(DIR, f)))

const NEW = ['10-mobile-360x766-dark.png', '11-platform-assets-light-1280.png']

// ---- 1. 新增两张图的 sha256 必须与其余所有图不同 ----
// 注意：已有 18 张里本来就有重复（01/04/05-matrix-default-light/06-opacity-100/08
// 渲染的是同一画面），那是存量事实，不属于 T12.1 的范围。
const newDupes = []
for (const f of NEW) {
  for (const [other, h] of hashes) {
    if (other !== f && h === hashes.get(f)) newDupes.push([f, other])
  }
}
console.log('files:', files.length)
console.log('new files:', NEW.join(', '))
console.log('new sha256:', NEW.map(f => hashes.get(f).slice(0, 16) + '…').join(' / '))
console.log('new-file duplicates:', newDupes.length ? JSON.stringify(newDupes) : 'none')

// ---- 2. 像素采样 ----
const sample = (name, points) => {
  const img = decodePng(fs.readFileSync(path.join(DIR, name)))
  const out = {}
  for (const [label, x, y] of points) out[label] = img.get(x, y).slice(0, 3).join(',')
  return { size: img.width + 'x' + img.height, ...out }
}

const N2 = '10-mobile-360x766-dark.png'
const N3 = '11-platform-assets-light-1280.png'
const N1 = '01-default-photo-light-1280.png'
const N1dark = '05-matrix-default-dark-1280.png'

const n2 = sample(N2, [['bgTopLeft', 4, 4], ['bgTopRight', 356, 4], ['bgBottom', 4, 762], ['cardCenter', 180, 383]])
// N3 的 qq.png 经 cover 铺满后，四周是透明区（透出 --ds-color-bg），中部是蓝色企鹅。
// 手挑坐标容易落在白肚皮上，改为在「卡片以外的背景区」网格扫描最饱和的蓝像素。
const n3 = sample(N3, [['bgTopLeft', 4, 4], ['bgEdgeMid', 4, 450], ['cardCenter', 640, 450]])
const n1 = sample(N1, [['bgTopLeft', 4, 4], ['bgTopRight', 1276, 4], ['bgBottom', 4, 896], ['cardCenter', 640, 450]])
const n1d = sample(N1dark, [['bgTopLeft', 4, 4], ['bgBottom', 4, 896]])

/** 两张同尺寸图在「卡片以外的背景区」的逐像素差异率 */
function backgroundDiffRate(aName, bName) {
  const a = decodePng(fs.readFileSync(path.join(DIR, aName)))
  const b = decodePng(fs.readFileSync(path.join(DIR, bName)))
  if (a.width !== b.width || a.height !== b.height) return -1
  const card = { x0: 130, y0: 200, x1: 1155, y1: 660 }
  // 右上角主题切换按钮（浅色/深色）是 UI，不算背景
  const btn = { x0: 1150, y0: 40, x1: 1260, y1: 100 }
  let total = 0, diff = 0
  for (let y = 2; y < a.height - 2; y += 3) {
    for (let x = 2; x < a.width - 2; x += 3) {
      if (x > card.x0 && x < card.x1 && y > card.y0 && y < card.y1) continue
      if (x > btn.x0 && x < btn.x1 && y > btn.y0 && y < btn.y1) continue
      const [ar, ag, ab] = a.get(x, y)
      const [br, bg, bb] = b.get(x, y)
      total += 1
      if (Math.abs(ar - br) + Math.abs(ag - bg) + Math.abs(ab - bb) > 12) diff += 1
    }
  }
  return { total, diff, rate: +(diff / total).toFixed(4) }
}

console.log('\nN2 (10-mobile-360x766-dark):', JSON.stringify(n2))
console.log('N3 (11-platform-assets-light-1280):', JSON.stringify(n3))
console.log('01-default-photo-light-1280 (参照):', JSON.stringify(n1))
console.log('05-matrix-default-dark-1280 (参照):', JSON.stringify(n1d))

// ---- 3. 断言 ----
let pass = 0, fail = 0
const check = (n, a, e) => {
  const A = JSON.stringify(a), E = JSON.stringify(e)
  if (A === E) { pass++; console.log('PASS', n) }
  else { fail++; console.log('FAIL', n, '| got', A, '| want', E) }
}

check('N2 尺寸 360x766', n2.size, '360x766')
check('N3 尺寸 1280x900', n3.size, '1280x900')
check('两张新图 sha256 与其余图均不同', newDupes.length, 0)
check('两张新图彼此不同', hashes.get(NEW[0]) !== hashes.get(NEW[1]), true)

const lum = c => { const [r, g, b] = c.split(',').map(Number); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const rOf = c => Number(c.split(',')[0])

console.log('\nN2 背景亮度: topLeft=' + lum(n2.bgTopLeft).toFixed(1) + ' topRight=' + lum(n2.bgTopRight).toFixed(1) + ' bottom=' + lum(n2.bgBottom).toFixed(1))
check('N2 背景不是浅色（三个采样点 R < 120）',
  [rOf(n2.bgTopLeft) < 120, rOf(n2.bgTopRight) < 120, rOf(n2.bgBottom) < 120], [true, true, true])
check('N2 背景与 light 默认图不同', n2.bgTopLeft !== n1.bgTopLeft, true)

const diffN3vsN1 = backgroundDiffRate(N3, N1)
console.log('\nN3 vs 01-default-photo-light 背景差异率:', JSON.stringify(diffN3vsN1))
console.log('  N3 采样:', n3.bgTopLeft, '|', n3.bgEdgeMid, '| 卡片', n3.cardCenter)
console.log('  01 采样:', n1.bgTopLeft, '|', n1.bgTopRight, '| 卡片', n1.cardCenter)
check('N3 背景与 01-default-photo-light 显著不同（差异率 > 20%）', diffN3vsN1.rate > 0.2, true)
check('N3 背景与 dark 默认图也不同', n3.bgTopLeft !== n1d.bgTopLeft, true)

const alphaOf = c => {
  const m = /\/\s*([\d.]+)\s*\)/.exec(c) || /,\s*([\d.]+)\s*\)/.exec(c)
  return m ? Number(m[1]) : 1
}

console.log('\n' + pass + ' passed, ' + fail + ' failed')
if (fail) process.exit(1)

// 供报告引用
fs.writeFileSync(path.resolve('docs/reports/assets/T12/_t12-1-evidence.json'), JSON.stringify({
  sha256: Object.fromEntries(hashes),
  newFiles: NEW,
  newFileDuplicates: newDupes,
  samples: { n2, n3, n1, n1d },
}, null, 2))
console.log('evidence written: docs/reports/assets/T12/_t12-1-evidence.json')
