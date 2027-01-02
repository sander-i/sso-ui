// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * 主题解析纯函数：平台定制化 × 用户主题 × 时间 → base / skin / tokens / assets。
 *
 * 来源：sso-ui `src/themes/resolve.ts`（行为逐字保留，golden-resolve 基线锁定）。
 * M3 的三处中性化：
 *
 * 1. 节日判定改为注入（`holidayResolver`），本包不依赖 `chinese-days`。
 * 2. 令牌变量名查表改为 `SHARED_TOKEN_VARS + extraTokenVars`，项目私有变量不外泄。
 * 3. 背景/左图不再写 `--login-*`，改为结构化 `assets`，由调用方映射变量名。
 */
import {
  SHARED_TOKEN_VARS,
  TOKEN_KEYS,
  type BackgroundMode,
  type Base,
  type ClientCustomization,
  type CustomHoliday,
  type ResolvedSkin,
  type Skin,
  type ThemePolicy,
  type TokenKey,
} from './types'
import {
  clockInTz,
  deviceTimezone,
  isValidTimezone,
  parseClock,
  toDateKey,
} from './time'
import { SKIN_META, type HolidayHit, type HolidayResolver, type SkinWithMeta } from './holiday'

export type Mode = 'auto' | 'manual'

export interface UserPref {
  mode: Mode
  skin: Skin
  base: Base
  timezone?: string
  /** 每个皮肤记住的手动昼夜选择 */
  variants?: Partial<Record<Skin, Base>>
}

export type ThemeSource =
  | 'url'
  | 'client-holiday'
  | 'client-skin'
  | 'client-fixed'
  | 'user'
  | 'global-holiday'
  | 'default'

/**
 * URL 深链覆盖（`?theme=` / `?skin=` / `?density=`）。
 * 只在本次页面存活期生效，不写回存储；优先级高于所有存储偏好与平台策略。
 */
export interface DeepLink {
  base?: Base
  skin?: string
  density?: string
}

/**
 * 纯字符串解析深链，零 DOM：调用方传 `location.search`。
 * 非法值被忽略；`theme` 只认 light/dark。
 */
export function parseDeepLink(search: string | null | undefined): DeepLink {
  const out: DeepLink = {}
  if (!search) return out
  try {
    const q = new URLSearchParams(search)
    const t = q.get('theme')
    if (t === 'light' || t === 'dark') out.base = t
    const s = q.get('skin')
    if (s) out.skin = s
    const d = q.get('density')
    if (d) out.density = d
  } catch {
    /* 非法查询串按无深链处理 */
  }
  return out
}

/** 背景资产键；值已是可直接写进 CSS 的字符串（图片含 `url("…")` 包裹） */
export type AssetKey = 'backgroundImage' | 'backgroundSize' | 'backgroundColor' | 'leftImage'

export const ASSET_KEYS: AssetKey[] = [
  'backgroundImage',
  'backgroundSize',
  'backgroundColor',
  'leftImage',
]

/** 结构化背景资产。调用方决定落到哪些变量（sso-ui 映射为 `--login-*`） */
export type ResolvedAssets = Partial<Record<AssetKey, string>>

/**
 * 资产键 → CSS 变量名的映射。
 * 未提供的键不写入；`backgroundSize` 通常与 `backgroundImage` 成对出现。
 */
export type AssetVarMap = Partial<Record<AssetKey, string>>

export interface ResolveOptions {
  /** 全局节日判定；缺省则不命中「全局节假日」档 */
  holidayResolver?: HolidayResolver
  /** 项目私有令牌键 → CSS 变量名；与 `SHARED_TOKEN_VARS` 合并 */
  extraTokenVars?: Partial<Record<TokenKey, string>>
}

export interface Resolved {
  base: Base
  skin: ResolvedSkin
  locked: boolean
  policy: ThemePolicy
  source: ThemeSource
  tz: string
  /** 背景形态；缺省 photo */
  backgroundMode: BackgroundMode
  /** CSS 变量名 → 值（已含 -- 前缀） */
  tokens: Record<string, string>
  /** 结构化背景资产；调用方映射成自己的变量名 */
  assets: ResolvedAssets
}

export interface HolidayMatch {
  holiday: CustomHoliday
  /** 命中 dates（具体日期）而非 annual（每年重复） */
  exact: boolean
}

/** 时区优先级：预览覆盖 > autoSwitch > theme > 用户 > 设备 */
export function effectiveTimezone(
  pref: UserPref,
  custom?: ClientCustomization | null,
  overrideTz?: string | null,
): string {
  if (isValidTimezone(overrideTz ?? undefined)) return overrideTz as string
  const wanted =
    custom?.theme?.autoSwitch?.timezone ||
    custom?.theme?.timezone ||
    pref.timezone
  return isValidTimezone(wanted) ? wanted : deviceTimezone()
}

export function allowedBases(custom?: ClientCustomization | null): Base[] {
  const policy = custom?.theme?.policy ?? 'inherit'
  if (policy === 'fixed') return [custom?.theme?.fixed?.base ?? 'light']
  const allowed = custom?.theme?.allowed?.filter(b => b === 'light' || b === 'dark') ?? []
  return allowed.length ? Array.from(new Set(allowed)) : ['light', 'dark']
}

export function holidayAllowed(custom?: ClientCustomization | null): boolean {
  return custom?.theme?.allowHoliday !== false
}

/** 平台自定义的昼夜时段（支持跨午夜），默认 06:00–18:00 */
export function isDaytimeFor(
  now: Date,
  tz: string,
  custom?: ClientCustomization | null,
): boolean {
  const auto = custom?.theme?.autoSwitch
  const start = parseClock(auto?.dayStart, 6 * 60)
  const end = parseClock(auto?.dayEnd, 18 * 60)
  if (start === end) return true
  const { hour, minute } = clockInTz(now, tz)
  const current = hour * 60 + minute
  return start < end
    ? current >= start && current < end
    : current >= start || current < end
}

/** 双底色皮肤按时段；单底色皮肤用自身默认底色 */
export function autoBase(
  skin: ResolvedSkin,
  now: Date,
  tz: string,
  custom?: ClientCustomization | null,
  holiday?: CustomHoliday | null,
): Base {
  if (skin === 'default') return isDaytimeFor(now, tz, custom) ? 'light' : 'dark'
  if (skin === 'brand') {
    const supportsBase = holiday?.supportsBase ?? true
    const defaultBase = holiday?.defaultBase ?? 'light'
    return supportsBase
      ? isDaytimeFor(now, tz, custom)
        ? 'light'
        : 'dark'
      : defaultBase
  }
  const meta = SKIN_META[skin as SkinWithMeta]
  return meta.supportsBase
    ? isDaytimeFor(now, tz, custom)
      ? 'light'
      : 'dark'
    : meta.defaultBase
}

/**
 * 平台自定义节日命中：dates / annual 均按目标时区换算。
 * 排序：priority 降序 → dates 精确命中优先 → id 字典序（保证稳定）。
 */
export function clientHolidayOf(
  now: Date,
  tz: string,
  list?: CustomHoliday[],
): HolidayMatch | null {
  if (!list?.length) return null
  const key = toDateKey(now, tz)
  const mmdd = key.slice(5)
  const hits: HolidayMatch[] = []
  for (const holiday of list) {
    const exact = (holiday.dates ?? []).includes(key)
    if (exact || (holiday.annual ?? []).includes(mmdd)) hits.push({ holiday, exact })
  }
  if (!hits.length) return null
  hits.sort((a, b) => {
    const p = (b.holiday.priority ?? 100) - (a.holiday.priority ?? 100)
    if (p !== 0) return p
    if (a.exact !== b.exact) return a.exact ? -1 : 1
    return a.holiday.id.localeCompare(b.holiday.id)
  })
  return hits[0]
}

function tokenVars(options?: ResolveOptions): Partial<Record<TokenKey, string>> {
  return options?.extraTokenVars
    ? { ...SHARED_TOKEN_VARS, ...options.extraTokenVars }
    : SHARED_TOKEN_VARS
}

function setToken(
  out: Record<string, string>,
  key: TokenKey,
  value: string,
  vars: Partial<Record<TokenKey, string>>,
): void {
  if (key === 'radius') {
    // 只有整数/小数 px 才能派生四档；非 px 值（如 '50%' / '0.5rem'）历史上写入的是
    // 无消费者的裸 radius 变量，等于无效，这里保持同样的空操作，避免把 lg 档单独改掉
    // 而 sm/md/xl 仍是默认值这种不一致。
    const m = /^(\d+(?:\.\d+)?)px$/.exec(value)
    if (m) {
      const n = Number(m[1])
      out['--ds-radius-sm'] = `${Math.round(n * 0.45)}px`
      out['--ds-radius-md'] = `${Math.round(n * 0.7)}px`
      out['--ds-radius-lg'] = `${Math.round(n)}px`
      out['--ds-radius-xl'] = `${Math.round(n * 1.4)}px`
    }
    return
  }
  const name = vars[key]
  // 未提供映射的项目私有键直接丢弃——共享层只写 --ds-*
  if (!name) return
  out[name] = value
}

function applyTokens(
  out: Record<string, string>,
  tokens: Partial<Record<TokenKey, string>> | undefined,
  vars: Partial<Record<TokenKey, string>>,
): void {
  if (!tokens) return
  for (const key of TOKEN_KEYS) {
    const value = tokens[key]
    if (typeof value === 'string' && value.trim()) setToken(out, key, value.trim(), vars)
  }
}

function firstUrl(values: Array<string | undefined>): string {
  return values.find((v): v is string => typeof v === 'string' && v.length > 0) ?? ''
}

const BACKGROUND_MODES: BackgroundMode[] = ['photo', 'gradient', 'solid']
/** 与 normalize.ts 的 COLOR_RE 同规则：3-8 位 hex 或 3-20 位字母色名 */
const SAFE_COLOR_RE = /^(?:#[0-9a-f]{3,8}|[a-z]{3,20})$/i

/**
 * 背景模式二次校验：normalize 是主闸门，但 resolveView 是对外导出的纯函数
 * （预览路径会直接调用），不能把未校验的字符串拼进 CSS 变量。
 */
function backgroundModeOf(custom: ClientCustomization | null): BackgroundMode {
  const value = custom?.backgroundMode
  return BACKGROUND_MODES.includes(value as BackgroundMode) ? (value as BackgroundMode) : 'photo'
}

function assetsOf(
  base: Base,
  custom: ClientCustomization | null,
  match: HolidayMatch | null,
): ResolvedAssets {
  const out: ResolvedAssets = {}
  const holidayAssets = match?.holiday.assets
  const platformAssets = custom?.assets
  const dark = base === 'dark'
  const mode = backgroundModeOf(custom)
  if (mode === 'photo') {
    const bg = dark
      ? firstUrl([holidayAssets?.darkBackground, platformAssets?.darkBackground])
      : firstUrl([holidayAssets?.lightBackground, platformAssets?.lightBackground])
    if (bg) {
      out.backgroundImage = `url("${bg}")`
      out.backgroundSize = 'cover'
    }
    // 无平台图 → 不设 override，由 CSS 变量兜底
  } else if (mode === 'solid') {
    const color = custom?.backgroundColor
    if (typeof color === 'string' && SAFE_COLOR_RE.test(color.trim())) {
      out.backgroundColor = color.trim()
    }
  }
  // gradient：不设任何背景资产，由调用方的渐变层负责
  const left = dark
    ? firstUrl([platformAssets?.leftImageDark, platformAssets?.leftImage])
    : firstUrl([platformAssets?.leftImage, platformAssets?.leftImageDark])
  if (left) out.leftImage = `url("${left}")`
  return out
}

/**
 * 纯函数：平台定制化 × 用户主题 × 时间 → base/skin/tokens/assets。
 * 优先级（计划 §5.5.2）：平台自定义节日 > 平台常驻皮肤 > 平台策略
 * > 用户手动 > 全局节假日 > 时间/默认。
 *
 * overrideTz 仅供预览 ?tz= 使用，优先级高于平台时区。
 */
export function resolveView(
  pref: UserPref,
  custom: ClientCustomization | null = null,
  now: Date = new Date(),
  overrideTz?: string | null,
  options?: ResolveOptions,
): Resolved {
  const tz = effectiveTimezone(pref, custom, overrideTz)
  const policy: ThemePolicy = custom?.theme?.policy ?? 'inherit'
  const fixed = custom?.theme?.fixed
  // 回滚开关（计划 §10.11 #7）：inherit + allowHoliday=false 退回“无定制”
  const rolledBack = policy === 'inherit' && custom?.theme?.allowHoliday === false
  const match = rolledBack ? null : clientHolidayOf(now, tz, custom?.holidays)
  const allowHoliday = holidayAllowed(custom)
  const autoEnabled = custom?.theme?.autoSwitch?.enabled !== false
  const manual = pref.mode === 'manual'
  const platformSkin = rolledBack ? undefined : custom?.skin

  let skin: ResolvedSkin
  let source: ThemeSource
  const globalHit: HolidayHit | null =
    !manual && allowHoliday ? options?.holidayResolver?.(now, tz) ?? null : null
  if (match) {
    skin = match.holiday.skin
    source = 'client-holiday'
  } else if (platformSkin) {
    skin = platformSkin
    source = 'client-skin'
  } else if (policy === 'fixed' && fixed?.skin) {
    skin = fixed.skin
    source = 'client-fixed'
  } else if (manual && (pref.skin === 'default' || allowHoliday)) {
    skin = pref.skin
    source = 'user'
  } else if (globalHit) {
    skin = globalHit.skin
    source = 'global-holiday'
  } else {
    skin = 'default'
    source = 'default'
  }

  const timeBase = autoBase(skin, now, tz, custom, match?.holiday ?? null)
  let base: Base
  if (policy === 'fixed') {
    base = fixed?.base ?? timeBase
  } else {
    // autoSwitch 关闭时，用户的 auto 按 manual 处理（取上次记住的底色）
    const want = manual || !autoEnabled ? pref.base : timeBase
    if (policy === 'selectable') {
      const allowed = allowedBases(custom)
      base = allowed.includes(want) ? want : allowed[0]
    } else {
      base = want
    }
  }

  const vars = tokenVars(options)
  const tokens: Record<string, string> = {}
  const assets: ResolvedAssets = {}
  if (!rolledBack) {
    applyTokens(tokens, custom?.tokens, vars)
    if (match) applyTokens(tokens, match.holiday.tokens, vars)
    Object.assign(assets, assetsOf(base, custom, match))
  }

  return {
    base,
    skin,
    locked: policy === 'fixed',
    policy,
    source,
    tz,
    backgroundMode: rolledBack ? 'photo' : backgroundModeOf(custom),
    tokens,
    assets,
  }
}

/**
 * 资产 → CSS 变量名。调用方传入自己的映射表；未映射的键不产出。
 * 例：`{ backgroundImage: '--login-bg-override', backgroundSize: '--login-bg-size' }`
 */
export function assetTokenVars(assets: ResolvedAssets, vars: AssetVarMap): Record<string, string> {
  const out: Record<string, string> = {}
  for (const key of ASSET_KEYS) {
    const name = vars[key]
    const value = assets[key]
    if (name && value) out[name] = value
  }
  return out
}
