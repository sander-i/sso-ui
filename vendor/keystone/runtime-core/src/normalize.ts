// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * 定制化 v2 归一化：v1 → v2 迁移 + 枚举/时区/日期/令牌白名单校验。
 *
 * 来源：sso-ui `src/customization/normalize.ts`（逐行保留）。
 * M3 中性化改动：`import.meta.env.DEV` 换成注入的 `warn` 回调——
 * 本包要在 node 下直接跑测试，`import.meta.env` 在非 Vite 环境是 undefined。
 */
import { isValidTimezone } from './time'
import {
  TOKEN_KEYS,
  type BackgroundMode,
  type Base,
  type ClientCustomization,
  type CustomHoliday,
  type HolidaySkin,
  type Layout,
  type LegacyLoginStyle,
  type Skin,
  type ThemePolicy,
  type TokenKey,
} from './types'

export interface NormalizeOptions {
  /** 告警回调；缺省静默。sso-ui 在 dev 构建里传 `console.warn` */
  warn?: (message: string, ...args: unknown[]) => void
}

const LAYOUTS: Layout[] = ['split', 'centered', 'minimal', 'fullscreen']
const BACKGROUND_MODES: BackgroundMode[] = ['photo', 'gradient', 'solid']
const SKINS: Skin[] = ['default', 'national-day', 'mid-autumn', 'spring-festival']
const HOLIDAY_SKINS: HolidaySkin[] = [...SKINS, 'brand']
const MAX_HOLIDAYS = 20
const MAX_TOKENS = 12
const DATE_RE = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const MD_RE = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const CLOCK_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const OPAQUE_KEYS = ['background', 'form', 'input', 'button', 'leftImage']

const EMPTY_OPACITIES: Record<string, number> = {
  background: 100,
  form: 100,
  input: 100,
  button: 100,
  leftImage: 80,
}

type Dict = Record<string, unknown>
type Warn = NormalizeOptions['warn']

function isDict(value: unknown): value is Dict {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function text(value: unknown, max = 256): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function baseValue(value: unknown): Base | undefined {
  return value === 'light' || value === 'dark' ? value : undefined
}

function skinValue(value: unknown): Skin | undefined {
  return SKINS.includes(value as Skin) ? (value as Skin) : undefined
}

function layoutValue(value: unknown): Layout | undefined {
  return LAYOUTS.includes(value as Layout) ? (value as Layout) : undefined
}

/** 背景形态白名单；缺省（undefined/null/空串）不告警，非法值告警后丢弃 */
function backgroundModeValue(value: unknown, warn?: Warn): BackgroundMode | undefined {
  if (value === undefined || value === null || value === '') return undefined
  if (BACKGROUND_MODES.includes(value as BackgroundMode)) return value as BackgroundMode
  warn?.('[customization] backgroundMode 不支持：', value)
  return undefined
}

function backgroundColorValue(value: unknown): string | undefined {
  const s = text(value, 64)
  return COLOR_RE.test(s) ? s : undefined
}

function realDate(value: string): boolean {
  const m = DATE_RE.exec(value)
  if (!m) return false
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const date = new Date(Date.UTC(y, mo - 1, d))
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === mo - 1 &&
    date.getUTCDate() === d
  )
}

const IMAGE_DATA_RE = /^data:image\/(?:png|jpe?g|gif|webp|avif|svg\+xml);/i
/** 会破坏 `url("…")` 包裹或追加第二个 url() 的字符 */
const UNSAFE_URL_CHARS = /["'\\()<>\s]/
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/
const SAFE_ORIGIN = 'https://sso.invalid'
const COLOR_RE = /^(?:#[0-9a-f]{3,8}|[a-z]{3,20})$/i

/**
 * 图片地址：https 或同源相对路径（计划 §10.7）。
 * 拒绝 `//host`（协议相对地址会被浏览器解析为外链）、引号/反斜杠/括号/空白
 * （可逃逸 `url("…")`），以及 `http:` 与未知协议。
 */
export function safeImageUrl(value: unknown): string {
  const s = text(value, 2048)
  if (!s) return ''
  if (UNSAFE_URL_CHARS.test(s) || CONTROL_CHARS.test(s)) return ''
  if (s.startsWith('//')) return ''
  if (/^data:/i.test(s)) return IMAGE_DATA_RE.test(s) ? s : ''
  if (/^(\/(?!\/)|\.\/|\.\.\/)/.test(s)) {
    try {
      return new URL(s, SAFE_ORIGIN).origin === SAFE_ORIGIN ? s : ''
    } catch {
      return ''
    }
  }
  try {
    return new URL(s).protocol === 'https:' ? s : ''
  } catch {
    return ''
  }
}

/**
 * v1 `background` 兼容：图片 URL / CSS 渐变 / 纯色。
 * 渐变与纯色由调用方分别落位到自己的变量（sso-ui 为 `--login-bg-override` / `--login-bg-color`）。
 */
export function safeBackground(value: unknown): string {
  const s = text(value, 2048)
  if (!s) return ''
  if (/gradient\s*\(/i.test(s)) {
    if (/[;{}<>"'\\]/.test(s) || /url\s*\(/i.test(s) || CONTROL_CHARS.test(s)) return ''
    return s
  }
  if (COLOR_RE.test(s)) return s
  return safeImageUrl(s)
}

const urlValue = safeImageUrl

/** 令牌值：禁止分号/花括号/url()/expression() 等越界写法 */
function tokenValue(value: unknown): string {
  const s = text(value, 128)
  if (!s) return ''
  if (/[;{}<>]/.test(s)) return ''
  if (/url\s*\(|expression\s*\(|javascript:/i.test(s)) return ''
  return s
}

function normalizeTokens(raw: unknown): Partial<Record<TokenKey, string>> | undefined {
  if (!isDict(raw)) return undefined
  const out: Partial<Record<TokenKey, string>> = {}
  let count = 0
  for (const key of TOKEN_KEYS) {
    if (count >= MAX_TOKENS) break
    const value = tokenValue(raw[key])
    if (!value) continue
    out[key] = value
    count += 1
  }
  return count ? out : undefined
}

function normalizeAssets(raw: unknown): ClientCustomization['assets'] | undefined {
  if (!isDict(raw)) return undefined
  const out: NonNullable<ClientCustomization['assets']> = {}
  const light = urlValue(raw.lightBackground)
  const dark = urlValue(raw.darkBackground)
  const left = urlValue(raw.leftImage)
  const leftDark = urlValue(raw.leftImageDark)
  if (light) out.lightBackground = light
  if (dark) out.darkBackground = dark
  if (left) out.leftImage = left
  if (leftDark) out.leftImageDark = leftDark
  return Object.keys(out).length ? out : undefined
}

function normalizeLegacy(raw: unknown): LegacyLoginStyle | null {
  if (!isDict(raw)) return null
  const opacities: Record<string, number> = { ...EMPTY_OPACITIES }
  if (isDict(raw.opacities)) {
    for (const key of OPAQUE_KEYS) {
      const value = raw.opacities[key]
      if (typeof value === 'number' && Number.isFinite(value)) {
        opacities[key] = Math.max(0, Math.min(100, value))
      }
    }
  }
  const legacyOpacity = typeof raw.opacity === 'number' && Number.isFinite(raw.opacity)
    ? Math.max(0, Math.min(100, raw.opacity))
    : 100
  if (!(isDict(raw.opacities) && typeof raw.opacities.form === 'number')) {
    opacities.form = legacyOpacity
  }
  const align = raw.align === 'left' || raw.align === 'right' ? raw.align : 'center'
  return {
    background: safeBackground(raw.background),
    icon: urlValue(raw.icon),
    title: text(raw.title, 128),
    inputPlaceholder: text(raw.inputPlaceholder, 64),
    accountPlaceholder: text(raw.accountPlaceholder, 64),
    passwordPlaceholder: text(raw.passwordPlaceholder, 64),
    opacity: legacyOpacity,
    opacities,
    align,
    leftImage: urlValue(raw.leftImage),
  }
}

function normalizeTheme(raw: unknown): ClientCustomization['theme'] | undefined {
  if (!isDict(raw)) return undefined
  const policy: ThemePolicy =
    raw.policy === 'fixed' || raw.policy === 'selectable' ? raw.policy : 'inherit'
  const out: NonNullable<ClientCustomization['theme']> = { policy }

  if (isDict(raw.fixed)) {
    const base = baseValue(raw.fixed.base)
    const skin = skinValue(raw.fixed.skin)
    if (base) out.fixed = { base, skin: skin ?? 'default' }
  }
  if (policy === 'fixed' && !out.fixed) out.fixed = { base: 'light', skin: 'default' }

  if (Array.isArray(raw.allowed)) {
    const allowed = Array.from(
      new Set(raw.allowed.filter((b): b is Base => b === 'light' || b === 'dark')),
    )
    if (allowed.length) out.allowed = allowed
  }
  if (typeof raw.allowHoliday === 'boolean') out.allowHoliday = raw.allowHoliday
  const timezone = text(raw.timezone, 64)
  if (isValidTimezone(timezone)) out.timezone = timezone

  if (isDict(raw.autoSwitch)) {
    const auto: NonNullable<NonNullable<ClientCustomization['theme']>['autoSwitch']> = {
      enabled: raw.autoSwitch.enabled !== false,
    }
    const start = text(raw.autoSwitch.dayStart, 5)
    const end = text(raw.autoSwitch.dayEnd, 5)
    if (CLOCK_RE.test(start)) auto.dayStart = start
    if (CLOCK_RE.test(end)) auto.dayEnd = end
    const tz = text(raw.autoSwitch.timezone, 64)
    if (isValidTimezone(tz)) auto.timezone = tz
    out.autoSwitch = auto
  }
  return out
}

function normalizeHoliday(raw: unknown, index: number): CustomHoliday | null {
  if (!isDict(raw)) return null
  const dates = Array.isArray(raw.dates)
    ? Array.from(new Set(raw.dates.filter((d): d is string => typeof d === 'string' && realDate(d)))).slice(0, 31)
    : []
  const annual = Array.isArray(raw.annual)
    ? Array.from(new Set(raw.annual.filter((d): d is string => typeof d === 'string' && MD_RE.test(d)))).slice(0, 31)
    : []
  if (!dates.length && !annual.length) return null

  const id = text(raw.id, 64) || `holiday-${index + 1}`
  const name = text(raw.name, 64) || id
  const rawSkin = text(raw.skin, 32)
  const skin: HolidaySkin = HOLIDAY_SKINS.includes(rawSkin as HolidaySkin)
    ? (rawSkin as HolidaySkin)
    : 'brand'

  const holiday: CustomHoliday = { id, name, skin }
  if (dates.length) holiday.dates = dates
  if (annual.length) holiday.annual = annual
  if (typeof raw.supportsBase === 'boolean') holiday.supportsBase = raw.supportsBase
  const defaultBase = baseValue(raw.defaultBase)
  if (defaultBase) holiday.defaultBase = defaultBase
  if (typeof raw.priority === 'number' && Number.isFinite(raw.priority)) {
    holiday.priority = Math.max(0, Math.min(1000, Math.round(raw.priority)))
  }
  const tokens = normalizeTokens(raw.tokens)
  if (tokens) holiday.tokens = tokens
  if (isDict(raw.assets)) {
    const assets: NonNullable<CustomHoliday['assets']> = {}
    const light = urlValue(raw.assets.lightBackground)
    const dark = urlValue(raw.assets.darkBackground)
    if (light) assets.lightBackground = light
    if (dark) assets.darkBackground = dark
    if (Object.keys(assets).length) holiday.assets = assets
  }
  return holiday
}

type Brand = NonNullable<ClientCustomization['brand']>

function normalizeBrand(raw: unknown): Brand | undefined {
  if (!isDict(raw)) return undefined
  const out: Brand = {}
  const logo = urlValue(raw.logo)
  const title = text(raw.title, 128)
  const footer = text(raw.footer, 200)
  const favicon = urlValue(raw.favicon)
  if (logo) out.logo = logo
  if (title) out.title = title
  if (footer) out.footer = footer
  if (favicon) out.favicon = favicon
  return Object.keys(out).length ? out : undefined
}

/**
 * 在平台显式配置过的 legacy 段上补品牌 logo/title。
 * 不凭空合成整段——否则无法区分“平台配置了该端”与“仅有品牌字段”。
 */
function legacyWithBrand(
  legacy: LegacyLoginStyle | null,
  brand: Brand,
): LegacyLoginStyle | undefined {
  if (!legacy) return undefined
  const base: LegacyLoginStyle = {
    ...legacy,
    opacities: { ...EMPTY_OPACITIES, ...legacy.opacities },
  }
  return {
    ...base,
    icon: base.icon || brand.logo || '',
    title: base.title || brand.title || '',
  }
}

function readAllowRegister(raw: unknown): boolean | undefined {
  if (!isDict(raw)) return undefined
  return typeof raw.allowRegister === 'boolean' ? raw.allowRegister : undefined
}

function fromV1(raw: Dict, clientId: string): ClientCustomization {
  const style = normalizeLegacy(isDict(raw.style) ? raw.style : raw.web)
  const android = normalizeLegacy(raw.android)
  const brand: Brand = {}
  if (style?.icon) brand.logo = style.icon
  if (style?.title) brand.title = style.title

  const result: ClientCustomization = {
    version: 2,
    layout: style?.leftImage ? 'split' : 'centered',
    theme: { policy: 'inherit' },
  }
  if (clientId) result.clientId = clientId
  if (Object.keys(brand).length) result.brand = brand
  // 只有图片地址能进 assets；渐变/纯色仍由 legacy `web` 段驱动旧变量
  const background = style ? safeImageUrl(style.background) : ''
  const leftImage = style?.leftImage || ''
  if (background || leftImage) {
    result.assets = {}
    if (background) result.assets.lightBackground = background
    if (leftImage) result.assets.leftImage = leftImage
  }

  const web = legacyWithBrand(style, brand)
  if (web) result.web = web
  const androidStyle = legacyWithBrand(android, brand)
  if (androidStyle) result.android = androidStyle

  const allowRegister = readAllowRegister(raw.features)
  if (allowRegister !== undefined) result.features = { allowRegister }
  return result
}

function fromV2(raw: Dict, clientId: string, warn?: Warn): ClientCustomization {
  const result: ClientCustomization = { version: 2 }
  if (clientId) result.clientId = clientId

  const brand = normalizeBrand(raw.brand)
  if (brand) result.brand = brand

  const layout = layoutValue(raw.layout)
  if (layout) result.layout = layout
  const backgroundMode = backgroundModeValue(raw.backgroundMode, warn)
  if (backgroundMode) result.backgroundMode = backgroundMode
  const backgroundColor = backgroundColorValue(raw.backgroundColor)
  if (backgroundColor) result.backgroundColor = backgroundColor
  const assets = normalizeAssets(raw.assets)
  if (assets) result.assets = assets
  const tokens = normalizeTokens(raw.tokens)
  if (tokens) result.tokens = tokens
  const theme = normalizeTheme(raw.theme)
  if (theme) result.theme = theme
  const skin = skinValue(raw.skin)
  if (skin) result.skin = skin

  if (Array.isArray(raw.holidays)) {
    const holidays = raw.holidays
      .slice(0, MAX_HOLIDAYS)
      .map(normalizeHoliday)
      .filter((h): h is CustomHoliday => h !== null)
    if (holidays.length) result.holidays = holidays
  }

  const allowRegister = readAllowRegister(raw.features)
  if (allowRegister !== undefined) result.features = { allowRegister }

  const brandValues: Brand = brand ?? {}
  const web = legacyWithBrand(normalizeLegacy(raw.web), brandValues)
  if (web) result.web = web
  const android = legacyWithBrand(normalizeLegacy(raw.android), brandValues)
  if (android) result.android = android
  return result
}

function isV1(raw: Dict): boolean {
  if (raw.version === 1) return true
  if (raw.version === 2) return false
  return !isDict(raw.theme) && !isDict(raw.brand) && (isDict(raw.style) || isDict(raw.web))
}

/**
 * v1 → v2 归一化 + 枚举/时区/日期/令牌白名单校验。
 * 未知字段忽略，非法条目丢弃；整体失败返回 null（调用方回落默认样式）。
 */
export function normalizeClientCustomization(
  raw: unknown,
  clientId?: string,
  options?: NormalizeOptions,
): ClientCustomization | null {
  if (!isDict(raw)) return null
  try {
    const id = text(raw.clientId, 128) || text(clientId, 128) || ''
    return isV1(raw) ? fromV1(raw, id) : fromV2(raw, id, options?.warn)
  } catch (error) {
    options?.warn?.('[customization] normalize failed', error)
    return null
  }
}
