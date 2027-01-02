// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * @keystone/runtime-core —— 主题运行时核心（零依赖、零 DOM、零框架）
 *
 * 三层职责：
 *   types     契约与白名单（v2 customization）
 *   time      纯 `Intl` 时间工具
 *   resolve   六档优先级解析 + 结构化资产
 *   normalize v1→v2 归一化与安全闸门
 *   controller 框架无关状态机（存储 / 定时器 / 预览时钟）
 *
 * 平台差异经三个注入点进入：
 *   `holidayResolver`   全局节日判定（本包不依赖 chinese-days）
 *   `extraTokenVars`    项目私有令牌键 → CSS 变量名
 *   `assetVars`         背景资产键 → CSS 变量名（runtime-web / adapter-uni 消费）
 */

export type {
  Base,
  Skin,
  HolidaySkin,
  ResolvedSkin,
  Layout,
  ThemePolicy,
  BackgroundMode,
  TokenKey,
  CustomHoliday,
  LegacyLoginStyle,
  ClientCustomization,
  ThemeCapabilities,
} from './types'
export { TOKEN_KEYS, SHARED_TOKEN_VARS } from './types'

export {
  toDateKey,
  hourInTz,
  clockInTz,
  secondsOfDay,
  isValidTimezone,
  deviceTimezone,
  parseClock,
  parseWallTime,
} from './time'

export {
  SKIN_META,
  SKIN_VALUES,
  skinMeta,
  type SkinWithMeta,
  type HolidayHit,
  type HolidayResolver,
} from './holiday'

export {
  ASSET_KEYS,
  allowedBases,
  assetTokenVars,
  autoBase,
  clientHolidayOf,
  effectiveTimezone,
  holidayAllowed,
  isDaytimeFor,
  parseDeepLink,
  resolveView,
  type AssetKey,
  type AssetVarMap,
  type DeepLink,
  type HolidayMatch,
  type Mode,
  type ResolveOptions,
  type Resolved,
  type ResolvedAssets,
  type ThemeSource,
  type UserPref,
} from './resolve'

export {
  normalizeClientCustomization,
  safeBackground,
  safeImageUrl,
  type NormalizeOptions,
} from './normalize'

export {
  THEME_STORAGE_KEY,
  createThemeController,
  type ThemeController,
  type ThemeControllerOptions,
  type ThemeControllerState,
  type ThemeStorage,
} from './controller'
