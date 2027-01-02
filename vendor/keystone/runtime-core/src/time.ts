// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * 时间与时钟工具：纯 `Intl`，零依赖、零 DOM。
 * 来自 sso-ui `src/themes/holidays.ts`（纯函数部分）与 `src/themes/resolve.ts` 的
 * `parseClock` / `parseWallTime`。
 */

/** 把某一时刻换算成指定时区的 YYYY-MM-DD */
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

/** '06:00' → 360；非法值回落 fallback（分钟） */
export function parseClock(value: string | undefined, fallback: number): number {
  if (!value) return fallback
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value)
  if (!m) return fallback
  return Number(m[1]) * 60 + Number(m[2])
}

/**
 * 把 YYYY-MM-DDTHH:mm[:ss] 解释为目标时区的墙上时间。
 * 无法解析时返回 null。
 *
 * DST 说明：夏令时切换造成的「不存在的墙上时间」（如纽约 2026-03-08 02:30）
 * 会被解析为切换后的时刻；「重复的墙上时间」取第一次出现。这是预览语义，
 * 不做告警——生产解析走真实时钟，不会命中这两种情形。
 */
export function parseWallTime(raw: string | undefined, tz: string): Date | null {
  if (!raw) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(raw.trim())
  if (!m) return null
  const [, y, mo, d, h, mi, s] = m
  const year = Number(y)
  const month = Number(mo)
  const day = Number(d)
  const hour = Number(h)
  const minute = Number(mi)
  const second = Number(s ?? 0)
  if (
    month < 1 || month > 12 ||
    day < 1 || day > 31 ||
    hour > 23 || minute > 59 || second > 59
  ) return null
  const wall = Date.UTC(year, month - 1, day, hour, minute, second)
  let ts = wall
  // 两次修正足以覆盖夏令时切换（offset 随瞬时变化）
  for (let i = 0; i < 2; i += 1) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(ts))
    const get = (type: string) => Number(parts.find(p => p.type === type)?.value ?? '0')
    const shown = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'))
    ts += wall - shown
  }
  const out = new Date(ts)
  return Number.isNaN(out.getTime()) ? null : out
}
