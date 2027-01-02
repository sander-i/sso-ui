// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * 皮肤元数据与节日命中契约（纯常量，无依赖）。
 *
 * 节日**判定**不在本包：`holidayResolver` 由调用方注入（sso-ui 传自己的
 * `holidayOf`，M4 会挪进 `@keystone/skins`）。这样 runtime-core 保持零依赖，
 * 不引入 `chinese-days`，也不与 M4 的时间源绑定。
 */
import type { Skin } from './types'

export const SKIN_VALUES: Skin[] = ['default', 'national-day', 'mid-autumn', 'spring-festival']

/** 皮肤能力表：是否提供昼夜两套、默认底色、展示名 */
export const SKIN_META = {
  'national-day': { supportsBase: true, defaultBase: 'light', label: '国庆' },
  'mid-autumn': { supportsBase: true, defaultBase: 'dark', label: '中秋' },
  'spring-festival': { supportsBase: true, defaultBase: 'light', label: '春节' },
} as const

export type SkinWithMeta = keyof typeof SKIN_META

/** 全局节日命中结果 */
export interface HolidayHit {
  name: string
  skin: Skin
  source: 'global' | 'client'
}

/** 节日判定回调；(now, tz) 由 resolveView 提供 */
export type HolidayResolver = (now: Date, tz: string) => HolidayHit | null

export function skinMeta(skin: Skin) {
  return skin === 'default' ? null : SKIN_META[skin]
}
