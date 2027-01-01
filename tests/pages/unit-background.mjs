/**
 * T12 单元验证：backgroundMode 契约 / normalize 白名单 / resolve 三分支。
 *
 * 用 esbuild 把 TS 源码打成 CJS 后在 node 里跑（与 am-ui 的 test:customization 同法），
 * 不依赖 dev server。
 *
 * 覆盖指令 §8.1：
 * - 三种模式 × {有平台图, 无平台图} × {light, dark}
 * - 非法 backgroundMode → 回落 photo
 * - solid 非法色值被丢弃
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const root = process.cwd()
const cacheDir = path.join(root, 'node_modules', '.cache')
fs.mkdirSync(cacheDir, { recursive: true })
const outfile = path.join(cacheDir, 't12-background-unit.cjs')

execFileSync(
  path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'esbuild.cmd' : 'esbuild'),
  [
    'src/themes/resolve.ts',
    '--bundle',
    '--platform=node',
    '--format=cjs',
    '--alias:@=./src',
    '--define:import.meta.env.DEV=false',
    '--outfile=' + outfile,
  ],
  { stdio: 'inherit', cwd: root, shell: process.platform === 'win32' },
)

const require = createRequire(import.meta.url)
const { resolveView } = require(outfile)

let pass = 0
let fail = 0
const check = (name, actual, expected) => {
  const a = JSON.stringify(actual)
  const e = JSON.stringify(expected)
  if (a === e) {
    pass++
    console.log('PASS', name)
  } else {
    fail++
    console.log('FAIL', name, '| got', a, '| want', e)
  }
}

const pref = (base) => ({ mode: 'manual', skin: 'default', base })

const platformCustom = (mode, extra = {}) => ({
  version: 2,
  theme: { policy: 'fixed', fixed: { base: 'light', skin: 'default' } },
  assets: {
    lightBackground: '/brand/light.webp',
    darkBackground: '/brand/dark.webp',
  },
  ...(mode === undefined ? {} : { backgroundMode: mode }),
  ...extra,
})

// 固定底色：用 policy=fixed 排除昼夜自动推导的干扰
const customWithBase = (base, patch) => ({
  ...platformCustom(patch.backgroundMode, patch),
  theme: { policy: 'fixed', fixed: { base, skin: 'default' } },
})

const view = (custom, base) =>
  resolveView({ mode: 'manual', skin: 'default', base }, custom, new Date('2026-10-21T10:00:00Z'), 'Asia/Shanghai')

// ---- 1. photo（缺省）：取当前底色的平台图，不跨底色兜底 ----
const photoLight = view(customWithBase('light', { backgroundMode: undefined }), 'light')
check('缺省 → backgroundMode = photo', photoLight.backgroundMode, 'photo')
check('photo/light 用浅色图', photoLight.tokens['--login-bg-override'], 'url("/brand/light.webp")')
const photoDark = view(customWithBase('dark', { backgroundMode: undefined }), 'dark')
check('photo/dark 用深色图', photoDark.tokens['--login-bg-override'], 'url("/brand/dark.webp")')

// ---- 2. photo 无平台图：不设 override，交给 CSS 主题变量兜底 ----
const noAssets = {
  version: 2,
  theme: { policy: 'fixed', fixed: { base: 'light', skin: 'default' } },
}
const photoNone = view(noAssets, 'light')
check('photo 无平台图 → backgroundMode 仍为 photo', photoNone.backgroundMode, 'photo')
check('photo 无平台图 → 不写 --login-bg-override', '--login-bg-override' in photoNone.tokens, false)
check('photo 无平台图 → 不写 --login-bg-size', '--login-bg-size' in photoNone.tokens, false)

// ---- 3. 跨底色兜底已删除：dark 底色只有 light 图时不得复用 ----
const onlyLight = {
  version: 2,
  theme: { policy: 'fixed', fixed: { base: 'dark', skin: 'default' } },
  assets: { lightBackground: '/brand/light.webp' },
}
const crossFallback = view(onlyLight, 'dark')
check('dark 底色缺深色图 → 不复用浅色图', '--login-bg-override' in crossFallback.tokens, false)

// ---- 4. gradient：不设任何背景变量 ----
const gradient = view(customWithBase('light', { backgroundMode: 'gradient' }), 'light')
check('gradient → backgroundMode', gradient.backgroundMode, 'gradient')
check('gradient 不写 override', '--login-bg-override' in gradient.tokens, false)
check('gradient 不写 color', '--login-bg-color' in gradient.tokens, false)

// ---- 5. solid：写纯色 ----
const solid = view(
  customWithBase('light', { backgroundMode: 'solid', backgroundColor: '#123456' }),
  'light',
)
check('solid → backgroundMode', solid.backgroundMode, 'solid')
check('solid 写 --login-bg-color', solid.tokens['--login-bg-color'], '#123456')
check('solid 不写 override', '--login-bg-override' in solid.tokens, false)

// ---- 6. solid 无纯色：什么都不写 ----
const solidEmpty = view(customWithBase('light', { backgroundMode: 'solid' }), 'light')
check('solid 无纯色 → 不写 --login-bg-color', '--login-bg-color' in solidEmpty.tokens, false)

// ---- 7. 非法 backgroundMode（绕过 normalize 直接喂脏值）→ 回落 photo ----
const dirtyMode = view(customWithBase('light', { backgroundMode: 'video' }), 'light')
check('非法 backgroundMode → photo', dirtyMode.backgroundMode, 'photo')
check('非法 backgroundMode → 仍按 photo 取图', dirtyMode.tokens['--login-bg-override'], 'url("/brand/light.webp")')

// ---- 8. solid 非法色值：normalize 层丢弃后 resolve 不应写入 ----
const invalidColor = view(
  customWithBase('light', { backgroundMode: 'solid', backgroundColor: 'red;url(x)' }),
  'light',
)
check('solid 非法色值被丢弃', '--login-bg-color' in invalidColor.tokens, false)

// ---- 9. 左图仍按底色取，且不受 backgroundMode 影响 ----
const leftCustom = {
  version: 2,
  theme: { policy: 'fixed', fixed: { base: 'dark', skin: 'default' } },
  assets: { leftImage: '/brand/left-light.webp', leftImageDark: '/brand/left-dark.webp' },
}
const leftDark = view(leftCustom, 'dark')
check('左图/dark 取深色左图', leftDark.tokens['--login-left-image'], 'url("/brand/left-dark.webp")')
const leftGradient = view({ ...leftCustom, backgroundMode: 'gradient' }, 'dark')
check('gradient 下左图仍然设置', leftGradient.tokens['--login-left-image'], 'url("/brand/left-dark.webp")')

console.log('\n' + pass + ' passed, ' + fail + ' failed')
process.exit(fail ? 1 : 0)
