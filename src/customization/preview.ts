// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

import { parseWallTime } from '@/themes/resolve'
import { setPreviewClock } from '@/themes/themeStore'
import { deviceTimezone, isValidTimezone } from '@/themes/holidays'
import type { ClientCustomization } from './types'

function q(value: unknown): string {
  return typeof value === 'string' ? value : Array.isArray(value) && typeof value[0] === 'string' ? value[0] : ''
}

/**
 * 预览时钟：?tz= 覆盖时区，?at= 按目标时区解释墙上时间。
 * 未给 ?at 时只覆盖时区（时间仍走真实时钟）。
 *
 * 墙上时间的目标时区与渲染时区保持一致（effectiveTimezone 同序）：
 * ?tz= > autoSwitch.timezone > theme.timezone > 设备定位时区（缺省 Asia/Shanghai）。
 */
export function applyPreviewClock(
  query: Record<string, unknown>,
  custom?: ClientCustomization | null,
): void {
  const tzParam = q(query.tz)
  const overrideTz = isValidTimezone(tzParam) ? tzParam : null
  const tz = overrideTz
    ?? custom?.theme?.autoSwitch?.timezone
    ?? custom?.theme?.timezone
    ?? deviceTimezone()
  const at = q(query.at)
  setPreviewClock(at ? parseWallTime(at, isValidTimezone(tz) ? tz : deviceTimezone()) : null, overrideTz)
}

export function previewClientId(query: Record<string, unknown>): string {
  return q(query.client_id) || q(query.client) || q(query.clientId)
}
