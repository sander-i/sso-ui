/**
 * resolveView 行为基线（M3 迁移前冻结）。
 *
 * 迁移到 @keystone/runtime-core 后，本脚本与 golden-resolve.json 必须逐字段相等——
 * 这是「行为零退化」的唯一判据，比人工点页面可靠。
 *
 * 运行（必须走 esbuild：resolve.ts 内部用了 `@/` alias，node 裸跑解析不到）：
 *   npm run test:resolve-golden          # --check
 *   npm run test:resolve-golden:write    # --write 重新生成基线
 *
 * 设计要点：
 * - 时间全部是显式 Date，不读系统时钟，不用 deviceTimezone()（避免机器相关）。
 * - 输出只保留判定字段 + tokens，不含 Date/函数，可稳定序列化。
 * - 每个 case 一行，方便 code review 与 diff。
 */
import { writeFileSync, readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { resolveView, parseWallTime } from '../../src/themes/resolve.ts'

const OUT = resolve(process.cwd(), 'tests/keystone/golden-resolve.json')

// ─────────────────────────── 时间点 ───────────────────────────

const TZS = ['Asia/Shanghai', 'America/New_York', 'UTC']
/** 昼夜边界：05:59 / 06:00 / 17:59 / 18:00；外加 23:59 与 00:00 覆盖跨日 */
const WALLS = ['05:59', '06:00', '17:59', '18:00', '23:59', '00:00']
const BASE_DAY = '2026-05-18'

const times = {}
function addTime(key, wall, tz) {
  const d = parseWallTime(wall, tz)
  if (!d) throw new Error(`parseWallTime 失败: ${wall} @ ${tz}`)
  times[key] = d.toISOString()
}

for (const tz of TZS) {
  const slug = tz.replace('/', '-')
  for (const w of WALLS) addTime(`w-${slug}-${w.replace(':', '')}`, `${BASE_DAY}T${w}`, tz)
}
// 正午样本：B/C 组与昼夜无关的 case 都用它
addTime('w-midday', `${BASE_DAY}T12:00`, 'Asia/Shanghai')
// 全局节假日（chinese-days 数据）：国庆 / 中秋 / 春节，各取正午
addTime('h-national-day', '2026-10-01T12:00', 'Asia/Shanghai')
addTime('h-national-day-night', '2026-10-01T23:59', 'Asia/Shanghai')
addTime('h-mid-autumn', '2026-09-25T12:00', 'Asia/Shanghai')
addTime('h-spring-festival', '2027-02-06T12:00', 'Asia/Shanghai')
// 夏令时切换（纽约 2026-03-08 02:00 → 03:00）
addTime('h-dst-gap', '2026-03-08T03:00', 'America/New_York')

// ─────────────────────────── 用户偏好 ───────────────────────────

const prefs = {
  'p-auto-default-light': { mode: 'auto', skin: 'default', base: 'light', timezone: 'Asia/Shanghai' },
  'p-auto-default-dark': { mode: 'auto', skin: 'default', base: 'dark', timezone: 'Asia/Shanghai' },
  'p-manual-default-light': { mode: 'manual', skin: 'default', base: 'light', timezone: 'Asia/Shanghai' },
  'p-manual-default-dark': { mode: 'manual', skin: 'default', base: 'dark', timezone: 'Asia/Shanghai' },
  'p-auto-national-day-light': { mode: 'auto', skin: 'national-day', base: 'light', timezone: 'Asia/Shanghai' },
  'p-manual-mid-autumn-dark': { mode: 'manual', skin: 'mid-autumn', base: 'dark', timezone: 'Asia/Shanghai' },
  'p-auto-spring-festival-light': { mode: 'auto', skin: 'spring-festival', base: 'light', timezone: 'Asia/Shanghai' },
  // variants 只影响 setBase 的写入，不影响 resolve；留一个带 variants 的样本防签名漂移
  'p-manual-default-dark-variants': {
    mode: 'manual', skin: 'default', base: 'dark', timezone: 'Asia/Shanghai',
    variants: { 'national-day': 'light' },
  },
}

// ─────────────────────────── 平台定制化 ───────────────────────────

function holiday(extra) {
  return { id: 'h1', name: '测试节日', skin: 'national-day', ...extra }
}

const customs = {
  none: null,
  'inherit-plain': { version: 2, theme: { policy: 'inherit' } },
  'platform-skin': { version: 2, theme: { policy: 'inherit' }, skin: 'national-day' },
  // 回滚开关：inherit + allowHoliday=false 退回「无定制」，skin/tokens 一并失效
  rollback: {
    version: 2,
    theme: { policy: 'inherit', allowHoliday: false },
    skin: 'national-day',
    tokens: { accent: '#ff0000' },
  },
  'fixed-dark': { version: 2, theme: { policy: 'fixed', fixed: { base: 'dark', skin: 'mid-autumn' } } },
  'fixed-light': { version: 2, theme: { policy: 'fixed', fixed: { base: 'light', skin: 'default' } } },
  'selectable-light-only': { version: 2, theme: { policy: 'selectable', allowed: ['light'] } },
  // allowed 含非法值 → 过滤后为空 → 回落到 ['light','dark']
  'selectable-invalid': { version: 2, theme: { policy: 'selectable', allowed: ['purple'] } },
  tokens: {
    version: 2,
    theme: { policy: 'inherit' },
    tokens: {
      accent: '#123456', accent2: '#223344', accentSoft: '#334455',
      bg: '#000001', surface: '#ffffff', surfaceDark: '#111111',
      text: '#222222', textMuted: '#333333',
      radius: '8px', fontSans: 'Inter, sans-serif',
    },
  },
  // radius 非 px → 空操作（不派生动四档）
  'radius-non-px': { version: 2, tokens: { radius: '50%' } },
  'holidays-exact': {
    version: 2,
    theme: { policy: 'inherit' },
    holidays: [
      holiday({
        id: 'h-exact', name: '公司日', dates: [BASE_DAY],
        skin: 'brand', supportsBase: false, defaultBase: 'dark', priority: 200,
        tokens: { accent: '#abcdef' },
        assets: { lightBackground: '/l.png', darkBackground: '/d.png' },
      }),
    ],
  },
  'holidays-annual': {
    version: 2,
    theme: { policy: 'inherit' },
    holidays: [holiday({ id: 'h-annual', name: '周年', annual: ['05-18'], skin: 'spring-festival' })],
  },
  // 排序：priority 降序 → exact 优先 → id 字典序
  'holidays-conflict': {
    version: 2,
    theme: { policy: 'inherit' },
    holidays: [
      holiday({ id: 'b-low', name: '低', dates: [BASE_DAY], skin: 'default', priority: 10 }),
      holiday({ id: 'a-high', name: '高', dates: [BASE_DAY], skin: 'national-day', priority: 50 }),
      holiday({ id: 'c-tie', name: '同优先', dates: [BASE_DAY], skin: 'mid-autumn', priority: 50 }),
    ],
  },
  'assets-photo': {
    version: 2,
    backgroundMode: 'photo',
    assets: { lightBackground: '/lb.jpg', darkBackground: '/db.jpg', leftImage: '/l1.jpg', leftImageDark: '/l2.jpg' },
  },
  'assets-solid': { version: 2, backgroundMode: 'solid', backgroundColor: '#123456' },
  // 非法色 → SAFE_COLOR_RE 拦截，不写入变量
  'assets-solid-unsafe': { version: 2, backgroundMode: 'solid', backgroundColor: 'javascript:alert(1)' },
  'assets-gradient': { version: 2, backgroundMode: 'gradient', backgroundColor: '#123456' },
  'auto-off': { version: 2, theme: { policy: 'inherit', autoSwitch: { enabled: false } } },
  'auto-window': {
    version: 2,
    theme: { policy: 'inherit', autoSwitch: { enabled: true, dayStart: '08:00', dayEnd: '20:00' } },
  },
  'auto-window-cross-midnight': {
    version: 2,
    theme: { policy: 'inherit', autoSwitch: { enabled: true, dayStart: '22:00', dayEnd: '06:00' } },
  },
  // start === end → 恒为白天
  'auto-start-eq-end': {
    version: 2,
    theme: { policy: 'inherit', autoSwitch: { enabled: true, dayStart: '00:00', dayEnd: '00:00' } },
  },
  'tz-custom': { version: 2, theme: { policy: 'inherit', timezone: 'America/New_York' } },
  // autoSwitch.timezone 优先于 theme.timezone
  'tz-auto-invalid': {
    version: 2,
    theme: { policy: 'inherit', timezone: 'Bad/Zone', autoSwitch: { enabled: true, timezone: 'America/New_York' } },
  },
  // 全非法 → 回落 pref.timezone（保证不触达 deviceTimezone，结果与机器无关）
  'tz-invalid-all': { version: 2, theme: { policy: 'inherit', timezone: 'Bad/Zone' } },
  'combo-skin-holiday-tokens': {
    version: 2,
    skin: 'national-day',
    theme: { policy: 'selectable', allowed: ['light', 'dark'], allowHoliday: true },
    tokens: { accent: '#0f0f0f', radius: '6px' },
    holidays: [holiday({ id: 'h-combo', name: '组合', dates: ['2026-10-01'], skin: 'brand', supportsBase: true })],
    backgroundMode: 'photo',
    assets: { lightBackground: '/cl.jpg', darkBackground: '/cd.jpg' },
  },
}

// ─────────────────────────── 参数矩阵 ───────────────────────────

const cases = []
const seen = new Set()

function addCase(p, c, t, overrideTz) {
  const key = `${p}|${c}|${t}|${overrideTz ?? ''}`
  if (seen.has(key)) return
  seen.add(key)
  cases.push({ p, c, t, ...(overrideTz ? { z: overrideTz } : {}) })
}

// A 组：时间敏感——昼夜边界 × 时区 × 少量定制
const A_PREFS = ['p-auto-default-light', 'p-manual-default-dark']
const A_CUSTOMS = ['none', 'platform-skin', 'auto-off', 'auto-window', 'auto-window-cross-midnight', 'tz-custom', 'holidays-exact']
for (const p of A_PREFS) {
  for (const c of A_CUSTOMS) {
    for (const t of Object.keys(times)) addCase(p, c, t)
  }
}

// B 组：定制化敏感——固定正午（上海），全量 prefs × customs
const MIDDAY = 'w-midday'
for (const p of Object.keys(prefs)) {
  for (const c of Object.keys(customs)) addCase(p, c, MIDDAY)
}

// C 组：预览路径（overrideTz 优先级最高，含非法值）
addCase('p-auto-default-light', 'inherit-plain', MIDDAY, 'America/New_York')
addCase('p-auto-default-light', 'inherit-plain', MIDDAY, 'Bad/Zone')
addCase('p-manual-mid-autumn-dark', 'tz-custom', MIDDAY, 'UTC')

// ─────────────────────────── 求值 ───────────────────────────

function sortKeys(obj) {
  return Object.fromEntries(Object.keys(obj).sort().map(k => [k, obj[k]]))
}

function run(c) {
  const r = resolveView(prefs[c.p], customs[c.c], new Date(times[c.t]), c.z ?? null)
  return {
    base: r.base,
    skin: r.skin,
    locked: r.locked,
    policy: r.policy,
    source: r.source,
    tz: r.tz,
    backgroundMode: r.backgroundMode,
    tokens: sortKeys(r.tokens),
  }
}

const rows = cases.map(c => ({
  ...c,
  o: run(c),
}))

// ─────────────────────────── 序列化 ───────────────────────────

function pretty(value) {
  return JSON.stringify(value, null, 2).split('\n').map((l, i) => (i === 0 ? l : `  ${l}`)).join('\n')
}

function render() {
  const head = [
    '{',
    `  "meta": ${pretty({
      purpose: 'resolveView 行为基线（M3 → @keystone/runtime-core 迁移前后必须逐字段相等）',
      check: 'npm run test:resolve-golden',
      regenerate: 'npm run test:resolve-golden:write',
      notes: [
        '时间点为固定 Date，不读系统时钟',
        'pref.timezone 恒为有效值，不触达 deviceTimezone，结果与机器无关',
        '全局节假日段的时间点依赖 chinese-days@1.5.9 数据；升该依赖需重跑 --write',
      ],
      counts: { prefs: Object.keys(prefs).length, customs: Object.keys(customs).length, times: Object.keys(times).length, cases: rows.length },
    })}`,
    `  "prefs": ${pretty(prefs)},`,
    `  "customs": ${pretty(customs)},`,
    `  "times": ${pretty(times)},`,
    '  "cases": [',
    rows.map(r => `    ${JSON.stringify(r)}`).join(',\n'),
    '  ]',
    '}',
    '',
  ]
  return head.join('\n')
}

const wanted = render()

if (process.argv.includes('--write')) {
  writeFileSync(OUT, wanted, 'utf8')
  console.log(`golden-resolve.json 已写入：${rows.length} 个 case`)
  process.exit(0)
}

// 默认 --check
if (!existsSync(OUT)) {
  console.error(`缺少基线：${OUT}\n先运行 npm run test:resolve-golden:write`)
  process.exit(1)
}
const actual = readFileSync(OUT, 'utf8')
if (actual === wanted) {
  console.log(`golden-resolve 一致：${rows.length} 个 case 全部匹配`)
  process.exit(0)
}

// 给出可读差异：逐 case 对比
const saved = JSON.parse(actual)
const savedMap = new Map(saved.cases.map(c => [`${c.p}|${c.c}|${c.t}|${c.z ?? ''}`, c.o]))
let shown = 0
let total = 0
for (const r of rows) {
  const key = `${r.p}|${r.c}|${r.t}|${r.z ?? ''}`
  const before = savedMap.get(key)
  if (!before) {
    total += 1
    if (shown++ < 20) console.error(`新增 case: ${key}\n  现在: ${JSON.stringify(r.o)}`)
    continue
  }
  if (JSON.stringify(before) !== JSON.stringify(r.o)) {
    total += 1
    if (shown++ < 20) {
      console.error(`不一致: ${key}`)
      console.error(`  基线: ${JSON.stringify(before)}`)
      console.error(`  现在: ${JSON.stringify(r.o)}`)
    }
  }
  savedMap.delete(key)
}
for (const [key, before] of savedMap) {
  total += 1
  if (shown++ < 20) console.error(`基线多出 case: ${key}\n  基线: ${JSON.stringify(before)}`)
}
console.error(`\n共 ${total} 处不一致（基线 ${saved.cases.length} / 现在 ${rows.length}）。`)
console.error('迁移若应改变行为，请先改代码再 npm run test:resolve-golden:write 并说明原因。')
process.exit(1)
