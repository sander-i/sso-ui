// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * 主题解析：M3 起由 `@keystone/runtime-core` 提供，本文件只做两件 sso-ui 专属的事：
 *
 * 1. 注入全局节日判定（`holidayOf`，依赖 `chinese-days`）；M4 前它留在项目层。
 * 2. 注入 sso-ui 私有令牌变量名，并把结构化 `assets` 映射回旧的 `--login-*` 变量。
 *
 * 对外签名与旧实现一致，调用方无需改动。
 */
import {
  assetTokenVars,
  resolveView as resolveCore,
} from '@keystone/runtime-core'
import type {
  AssetVarMap,
  ClientCustomization,
  ResolveOptions,
  Resolved,
  TokenKey,
  UserPref,
} from '@keystone/runtime-core'
import { holidayOf } from './holidays'

export type {
  HolidayMatch,
  Mode,
  Resolved,
  ThemeSource,
  UserPref,
} from '@keystone/runtime-core'
export {
  allowedBases,
  autoBase,
  clientHolidayOf,
  effectiveTimezone,
  holidayAllowed,
  isDaytimeFor,
  parseClock,
  parseWallTime,
} from '@keystone/runtime-core'

/** sso-ui 私有令牌：不进共享层，只在解析时注入 */
export const SSO_TOKEN_VARS: Partial<Record<TokenKey, string>> = {
  accent2: '--sso-accent-2',
  accentSoft: '--sso-accent-soft',
  surface: '--sso-surface',
  surfaceDark: '--sso-surface-dark',
}

/** 背景/左图的旧变量名；页面样式仍按 `--login-*` 取值 */
export const SSO_ASSET_VARS: AssetVarMap = {
  backgroundImage: '--login-bg-override',
  backgroundSize: '--login-bg-size',
  backgroundColor: '--login-bg-color',
  leftImage: '--login-left-image',
}

export const RESOLVE_OPTIONS: ResolveOptions = {
  // holidayOf 会返回 sso-ui 应用层扩展的 `birthday` 皮肤，而 runtime-core 0.2.0 的 HolidayHit/Skin
  // 类型尚未收录它；resolveView 对命中结果的 skin 原样透传（不做白名单过滤），所以这里只放宽类型。
  holidayResolver: holidayOf as unknown as ResolveOptions['holidayResolver'],
  extraTokenVars: SSO_TOKEN_VARS,
}

/**
 * 纯函数：平台定制化 × 用户主题 × 时间 → base/skin/tokens。
 * 优先级：平台自定义节日 > 平台常驻皮肤 > 平台策略 > 用户手动 > 全局节假日 > 时间/默认。
 */
export function resolveView(
  pref: UserPref,
  custom: ClientCustomization | null = null,
  now: Date = new Date(),
  overrideTz?: string | null,
): Resolved {
  const resolved = resolveCore(pref, custom, now, overrideTz, RESOLVE_OPTIONS)
  // 与旧实现一致：资产变量与令牌放在同一个 tokens 表里
  return {
    ...resolved,
    tokens: { ...resolved.tokens, ...assetTokenVars(resolved.assets, SSO_ASSET_VARS) },
  }
}
