// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * 定制化 v2 契约（前后端共用），来自 sso-ui `src/customization/types.ts`。
 * 对齐 docs/examples/client-customization.v2*.json；未知字段一律忽略。
 *
 * M3 中性化改动只有一处：`TOKEN_VARS` → `SHARED_TOKEN_VARS`，只保留 6 个 `--ds-*` 映射。
 * 项目私有变量（如 sso-ui 的 `--sso-accent-2`）不进共享层，由调用方经
 * `ResolveOptions.extraTokenVars` 注入。`TokenKey` 联合类型不变——契约字段不删。
 */

export type Base = 'light' | 'dark'
export type Skin = 'default' | 'national-day' | 'mid-autumn' | 'spring-festival'
/** 自定义节日可引用内置皮肤，或用 brand 表示「应用自己的色板/背景」 */
export type HolidaySkin = Skin | 'brand'
export type ResolvedSkin = Skin | 'brand'
export type Layout = 'split' | 'centered' | 'minimal' | 'fullscreen'
export type ThemePolicy = 'inherit' | 'fixed' | 'selectable'
export type BackgroundMode = 'photo' | 'gradient' | 'solid'

/** 允许平台覆盖的令牌白名单（其余一律忽略） */
export type TokenKey =
  | 'accent' | 'accent2' | 'accentSoft'
  | 'bg' | 'surface' | 'surfaceDark'
  | 'text' | 'textMuted'
  | 'radius' | 'fontSans'

export const TOKEN_KEYS: TokenKey[] = [
  'accent', 'accent2', 'accentSoft',
  'bg', 'surface', 'surfaceDark',
  'text', 'textMuted',
  'radius', 'fontSans',
]

/**
 * 共享令牌键 → CSS 变量名。只含 `--ds-*`。
 *
 * `radius` 的值会在 `resolveView` 里派生四档（sm/md/lg/xl），此处的 `--ds-radius-lg`
 * 仅作占位，实际不单独写入。
 */
export const SHARED_TOKEN_VARS: Partial<Record<TokenKey, string>> = {
  accent: '--ds-color-accent',
  bg: '--ds-color-bg',
  text: '--ds-color-text',
  textMuted: '--ds-color-text-muted',
  radius: '--ds-radius-lg',
  fontSans: '--ds-font-sans',
}

export interface CustomHoliday {
  id: string
  name: string
  /** 具体日期 ['2026-05-18'] */
  dates?: string[]
  /** 每年重复 ['05-18'] */
  annual?: string[]
  skin: HolidaySkin
  supportsBase?: boolean
  defaultBase?: Base
  /** 越大越优先，默认 100（高于全局节日的 10~30） */
  priority?: number
  tokens?: Partial<Record<TokenKey, string>>
  assets?: { lightBackground?: string; darkBackground?: string }
}

/** v1 登录样式（兼容字段，原样保留） */
export interface LegacyLoginStyle {
  background: string
  icon: string
  title: string
  inputPlaceholder: string
  accountPlaceholder: string
  passwordPlaceholder: string
  /** 旧版透明度（登录表单包裹层，0-100） */
  opacity: number
  /** 分控件透明度：background/form/input/button/leftImage，0-100 */
  opacities: Record<string, number>
  align: 'left' | 'center' | 'right'
  leftImage: string
}

export interface ClientCustomization {
  version: 2
  clientId?: string
  brand?: {
    logo?: string
    title?: string
    footer?: string
    favicon?: string
  }
  layout?: Layout
  /** 背景形态；缺省按 photo */
  backgroundMode?: BackgroundMode
  /** solid 模式纯色；photo 未配 assets 时由主题变量兜底 */
  backgroundColor?: string
  assets?: {
    lightBackground?: string
    darkBackground?: string
    leftImage?: string
    leftImageDark?: string
  }
  tokens?: Partial<Record<TokenKey, string>>
  theme?: {
    policy: ThemePolicy
    fixed?: { base: Base; skin: Skin }
    allowed?: Base[]
    allowHoliday?: boolean
    timezone?: string
    autoSwitch?: {
      enabled: boolean
      dayStart?: string
      dayEnd?: string
      timezone?: string
    }
  }
  /** 平台常驻皮肤（非节日也生效） */
  skin?: Skin
  holidays?: CustomHoliday[]
  features?: { allowRegister?: boolean }
  /** v1 兼容：登录页展示字段 */
  web?: LegacyLoginStyle
  android?: LegacyLoginStyle
}

export interface ThemeCapabilities {
  policy: ThemePolicy
  allowed: Base[]
  canPickTheme: boolean
  canToggleBase: boolean
  canAuto: boolean
  holidayAllowed: boolean
}
