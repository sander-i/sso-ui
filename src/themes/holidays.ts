// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

import { getDayDetail } from 'chinese-days'
import type { Base as KeystoneBase, Skin as KeystoneSkin } from '@keystone/runtime-core'

export type Base = KeystoneBase
/**
 * 应用层皮肤 = `@keystone/runtime-core` 的共享皮肤 + sso-ui 自带的 `birthday`。
 *
 * `birthday` 目前只在 sso-ui 内定义（见下方 BIRTHDAY_DATES 与 SKIN_META），runtime-core 0.2.0
 * 的 `Skin` 联合类型还没有收录它；resolveView 对 holidayResolver 命中结果里的 skin 原样透传，
 * 所以运行时不受影响，只在类型边界处与上游对齐（见 resolve.ts / themeStore.ts 的注释）。
 */
export type Skin = KeystoneSkin | 'birthday'

/** resolved.skin 的类型来自 runtime-core（不含 `birthday`），统一用字符串级判断识别生日皮肤 */
export function isBirthdaySkin(skin: string | undefined): boolean {
  return skin === 'birthday'
}

/** 中文节日名 → 皮肤。未列出的节日不套皮肤，避免"半成品皮肤"。
 * 生日不是公共假日（chinese-days 不会命中），只经手动选择或平台日期配置生效。 */
const SKIN_BY_CN_NAME: Record<string, Skin> = {
  '国庆节': 'national-day',
  '中秋节': 'mid-autumn',
  '中秋': 'mid-autumn',
  '春节': 'spring-festival',
}

/**
 * 内置生日日期（用户自用）：命中当天自动切到生日皮肤（auto 模式下优先生效）。
 * 默认只配 2026-12-10 这一天；要每年生日都触发，把 '12-10' 加进 BIRTHDAY_ANNUAL。
 * 这是前端内置的兜底配置，不依赖平台定制化 holidays[]（后端该枚举尚未收录 birthday）。
 */
export const BIRTHDAY_DATES: string[] = ['2026-12-10']
export const BIRTHDAY_ANNUAL: string[] = []

/** 皮肤分组：节日皮肤由公共假日触发；特定皮肤只手动选择，不参与节日自动切换 */
export type SkinGroup = 'holiday' | 'special'

/** 皮肤能力表：是否提供昼夜两套、默认底色、展示名、分组 */
export const SKIN_META = {
  'national-day': { group: 'holiday', supportsBase: true, defaultBase: 'light', label: '国庆' },
  'mid-autumn': { group: 'holiday', supportsBase: true, defaultBase: 'dark', label: '中秋' },
  'spring-festival': { group: 'holiday', supportsBase: true, defaultBase: 'light', label: '春节' },
  'birthday': { group: 'special', supportsBase: true, defaultBase: 'light', label: '生日' },
} as const

export type SkinWithMeta = keyof typeof SKIN_META

export interface HolidayHit {
  name: string
  skin: Skin
  source: 'global' | 'client'
}

/** 把某一时刻换算成指定时区的 YYYY-MM-DD（chinese-days 只认日期） */
export function toDateKey(d: Date, tz: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d)
  const get = (t: string) => parts.find(x => x.type === t)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

/** 目标时区的本地小时（0–23） */
export function hourInTz(d: Date, tz: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      hour12: false,
      hourCycle: 'h23',
    }).formatToParts(d)
    return Number(parts.find(x => x.type === 'hour')?.value ?? '0')
  } catch {
    return d.getHours()
  }
}

export function isDaytime(now: Date, tz: string): boolean {
  const h = hourInTz(now, tz)
  return h >= 6 && h < 18
}

export function isValidTimezone(tz?: string): tz is string {
  if (!tz) return false
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

export function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Shanghai'
  } catch {
    return 'Asia/Shanghai'
  }
}

/** 全局节假日命中（chinese-days：官方放假安排，含调休）；生日按内置日期最高优先命中。 */
export function holidayOf(date: Date, tz = 'Asia/Shanghai'): HolidayHit | null {
  const key = toDateKey(date, tz)
  if (BIRTHDAY_DATES.includes(key) || BIRTHDAY_ANNUAL.includes(key.slice(5))) {
    return { name: '生日', skin: 'birthday', source: 'global' }
  }
  let detail: { work: boolean; name: string }
  try {
    detail = getDayDetail(key)
  } catch {
    return null
  }
  if (detail.work) return null
  const cn = (detail.name || '').split(',')[1]?.trim()
  const skin = cn ? SKIN_BY_CN_NAME[cn] : undefined
  return skin ? { name: cn, skin, source: 'global' } : null
}

export function skinMeta(skin: Skin) {
  return skin === 'default' ? null : SKIN_META[skin]
}

/** 目标时区的本地时钟（24 小时制） */
export function clockInTz(d: Date, tz: string): { hour: number; minute: number; second: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      hourCycle: 'h23',
    }).formatToParts(d)
    const num = (type: string) => Number(parts.find(p => p.type === type)?.value ?? '0')
    return { hour: num('hour'), minute: num('minute'), second: num('second') }
  } catch {
    return { hour: d.getHours(), minute: d.getMinutes(), second: d.getSeconds() }
  }
}

/** 目标时区当天已过的秒数（0–86399） */
export function secondsOfDay(d: Date, tz: string): number {
  const { hour, minute, second } = clockInTz(d, tz)
  return hour * 3600 + minute * 60 + second
}
