// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * 框架无关主题控制器：sso-ui `src/themes/themeStore.ts` 的非 Vue 部分。
 *
 * 状态迁移规则、存储读写、昼夜边界定时器、`visibilitychange` 绑定均照搬原实现，
 * 差别只在「写 DOM」被抽成 `onApply` 回调——浏览器侧由 `@keystone/runtime-web`
 * 的 `bindController()` 接管，因此本包零 DOM、零框架。
 */
import {
  autoBase,
  effectiveTimezone,
  resolveView,
  type DeepLink,
  type ResolveOptions,
  type Resolved,
  type UserPref,
} from './resolve'
import { deviceTimezone, isValidTimezone, parseClock, secondsOfDay } from './time'
import { SKIN_VALUES } from './holiday'
import type { Base, ClientCustomization, ResolvedSkin, Skin, ThemeCapabilities } from './types'

export const THEME_STORAGE_KEY = 'ks-theme'

export interface ThemeStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export interface ThemeControllerOptions extends ResolveOptions {
  /** 存储键；sso-ui 传 `sso-theme`，新接入方用默认 `ks-theme` */
  storageKey?: string
  /** 存储实现；缺省用 `localStorage`，无则纯内存 */
  storage?: ThemeStorage | null
  /** 时钟；测试可注入固定时间 */
  now?: () => Date
  /**
   * URL 深链覆盖（`?theme=` / `?skin=` / `?density=`）。
   * 由调用方解析（浏览器传 `() => parseDeepLink(location.search)`），本包零 DOM。
   * 深链只在本次页面存活期生效，**不写回存储**；每次解析都重新求值。
   */
  deepLink?: DeepLink | (() => DeepLink | null | undefined)
  /** 解析结果变更后的落盘回调（写 DOM / 上报） */
  onApply?: (resolved: Resolved, ctx: { pref: UserPref; custom: ClientCustomization | null }) => void
  /** 是否在昼夜边界自动刷新，默认 true */
  scheduleBoundary?: boolean
}

export interface ThemeControllerState {
  pref: UserPref
  resolved: Resolved
  custom: ClientCustomization | null
  capabilities: ThemeCapabilities
}

export interface ThemeController {
  getState(): ThemeControllerState
  getPref(): UserPref
  getResolved(): Resolved
  getCustomization(): ClientCustomization | null
  getCapabilities(): ThemeCapabilities
  /** 当前生效的 URL 深链（无则空对象）；调用方可用它决定是否跳过落盘 */
  getDeepLink(): DeepLink
  activeTimezone(): string
  subscribe(listener: () => void): () => void
  init(): void
  refresh(now?: Date): Resolved
  setCustomization(next: ClientCustomization | null): void
  setMode(mode: UserPref['mode']): void
  setSkin(skin: Skin, base?: Base): void
  setBase(base: Base): void
  setTimezone(timezone?: string): void
  setPreviewClock(now?: Date | null, tz?: string | null): void
  clearPreviewClock(): void
  reset(): void
  dispose(): void
}

const BASE_VALUES: Base[] = ['light', 'dark']

function defaultPref(): UserPref {
  return { mode: 'auto', skin: 'default', base: 'light' }
}

function memoryStorage(): ThemeStorage {
  const map = new Map<string, string>()
  return {
    getItem: key => (map.has(key) ? (map.get(key) as string) : null),
    setItem: (key, value) => {
      map.set(key, value)
    },
  }
}

function defaultStorage(): ThemeStorage {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) return localStorage
  } catch {
    /* 隐私模式 / 沙箱：回落内存 */
  }
  return memoryStorage()
}

function hasTimers(): boolean {
  return typeof setTimeout === 'function' && typeof clearTimeout === 'function'
}

export function createThemeController(options: ThemeControllerOptions = {}): ThemeController {
  const storage = options.storage ?? defaultStorage()
  const storageKey = options.storageKey ?? THEME_STORAGE_KEY
  const nowFn = options.now ?? (() => new Date())
  const scheduleBoundary = options.scheduleBoundary !== false
  const resolveOptions: ResolveOptions = {
    holidayResolver: options.holidayResolver,
    extraTokenVars: options.extraTokenVars,
  }

  function readPref(): UserPref {
    try {
      const raw = storage.getItem(storageKey)
      if (!raw) return defaultPref()
      const parsed = JSON.parse(raw) as Partial<UserPref>
      return {
        mode: parsed.mode === 'manual' ? 'manual' : 'auto',
        skin: SKIN_VALUES.includes(parsed.skin as Skin) ? (parsed.skin as Skin) : 'default',
        base: BASE_VALUES.includes(parsed.base as Base) ? (parsed.base as Base) : 'light',
        timezone: isValidTimezone(parsed.timezone) ? parsed.timezone : undefined,
        variants: parsed.variants && typeof parsed.variants === 'object' ? parsed.variants : {},
      }
    } catch {
      return defaultPref()
    }
  }

  let pref: UserPref = readPref()
  let custom: ClientCustomization | null = null
  let previewAt: Date | null = null
  let previewTz: string | null = null

  /** 每次解析现读深链：URL 变化（SPA 内跳转）后下一次 refresh 即生效 */
  function currentDeepLink(): DeepLink {
    const source = options.deepLink
    if (!source) return {}
    try {
      return (typeof source === 'function' ? source() : source) ?? {}
    } catch {
      return {}
    }
  }

  /**
   * 深链覆盖解析结果。只改 base/skin，不写存储；source 标成 `url` 便于排查。
   * 空串 / 非法值由 `parseDeepLink()` 或调用方过滤。
   */
  function withDeepLink(next: Resolved): Resolved {
    const link = currentDeepLink()
    if (!link.base && !link.skin) return next
    return {
      ...next,
      base: link.base ?? next.base,
      skin: (link.skin as ResolvedSkin) ?? next.skin,
      source: 'url',
    }
  }

  let resolved: Resolved = withDeepLink(
    resolveView(pref, custom, nowFn(), previewTz, resolveOptions),
  )

  const listeners = new Set<() => void>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let started = false
  let visibilityBound = false

  function notify(): void {
    for (const listener of listeners) {
      try {
        listener()
      } catch {
        /* 单个订阅者出错不影响其余 */
      }
    }
  }

  function save(): void {
    try {
      storage.setItem(storageKey, JSON.stringify(pref))
    } catch {
      /* 隐私模式 / 存储满：忽略 */
    }
  }

  function capabilities(): ThemeCapabilities {
    const theme = custom?.theme
    const policy = theme?.policy ?? 'inherit'
    const allowed: Base[] =
      policy === 'fixed'
        ? [theme?.fixed?.base ?? 'light']
        : theme?.allowed?.length
          ? Array.from(new Set(theme.allowed))
          : ['light', 'dark']
    return {
      policy,
      allowed,
      canPickTheme: policy !== 'fixed',
      canToggleBase: policy !== 'fixed' && allowed.includes('light') && allowed.includes('dark'),
      canAuto: policy !== 'fixed' && theme?.autoSwitch?.enabled !== false,
      holidayAllowed: policy !== 'fixed' && theme?.allowHoliday !== false,
    }
  }

  function activeTimezone(): string {
    return effectiveTimezone(pref, custom, previewTz)
  }

  function nextBoundaryDelay(now: Date, tz: string, current: ClientCustomization | null): number {
    const secondsNow = secondsOfDay(now, tz)
    const boundaries = new Set<number>([0])
    const auto = current?.theme?.autoSwitch
    if (auto?.enabled !== false) {
      boundaries.add(parseClock(auto?.dayStart, 6 * 60) * 60)
      boundaries.add(parseClock(auto?.dayEnd, 18 * 60) * 60)
    }
    let best = 86400
    for (const target of boundaries) {
      let delta = target - secondsNow
      if (delta <= 0) delta += 86400
      if (delta < best) best = delta
    }
    return Math.max(1000, best * 1000 + 500)
  }

  function schedule(): void {
    if (!scheduleBoundary || !hasTimers()) return
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
    // 预览冻结时间时不自动推进
    if (previewAt) return
    timer = setTimeout(() => {
      refresh()
      schedule()
    }, nextBoundaryDelay(nowFn(), activeTimezone(), custom))
    // Node 下不让定时器阻止进程退出
    const handle = timer as unknown as { unref?: () => void }
    handle?.unref?.()
  }

  function refresh(now: Date = previewAt ?? nowFn()): Resolved {
    resolved = withDeepLink(resolveView(pref, custom, now, previewTz, resolveOptions))
    options.onApply?.(resolved, { pref, custom })
    notify()
    return resolved
  }

  function onVisibilityChange(): void {
    if (typeof document === 'undefined' || document.hidden) return
    refresh()
    schedule()
  }

  function init(): void {
    if (started) {
      refresh()
      return
    }
    started = true
    refresh()
    schedule()
    if (!visibilityBound && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange)
      visibilityBound = true
    }
  }

  function setCustomization(next: ClientCustomization | null): void {
    custom = next
    refresh()
    schedule()
  }

  function setMode(mode: UserPref['mode']): void {
    const caps = capabilities()
    if (mode === 'auto' && !caps.canAuto) return
    if (mode === 'manual' && pref.mode !== 'manual') {
      pref = {
        ...pref,
        mode,
        skin: resolved.skin === 'brand' ? 'default' : resolved.skin,
        base: resolved.base,
      }
    } else {
      pref = { ...pref, mode }
    }
    save()
    refresh()
  }

  function setSkin(skin: Skin, base?: Base): void {
    const caps = capabilities()
    if (caps.policy === 'fixed') return
    if (skin !== 'default' && !caps.holidayAllowed) return
    const tz = activeTimezone()
    const now = previewAt ?? nowFn()
    const remembered = base ?? pref.variants?.[skin]
    let nextBase = remembered ?? autoBase(skin, now, tz, custom)
    if (caps.policy === 'selectable' && !caps.allowed.includes(nextBase)) {
      nextBase = caps.allowed[0]
    }
    pref = {
      ...pref,
      mode: 'manual',
      skin,
      base: nextBase,
      variants: { ...pref.variants, [skin]: nextBase },
    }
    save()
    refresh()
  }

  function setBase(base: Base): void {
    const caps = capabilities()
    if (caps.policy === 'fixed') return
    if (caps.policy === 'selectable' && !caps.allowed.includes(base)) return
    pref = {
      ...pref,
      mode: 'manual',
      base,
      variants: { ...pref.variants, [pref.skin]: base },
    }
    save()
    refresh()
  }

  function setTimezone(timezone?: string): void {
    // 平台指定时区时，用户不可改
    if (custom?.theme?.autoSwitch?.timezone || custom?.theme?.timezone) return
    pref = { ...pref, timezone: isValidTimezone(timezone) ? timezone : undefined }
    save()
    refresh()
    schedule()
  }

  function setPreviewClock(now: Date | null = null, tz?: string | null): void {
    previewAt = now && !Number.isNaN(now.getTime()) ? now : null
    previewTz = isValidTimezone(tz ?? undefined) ? (tz as string) : null
    refresh()
    schedule()
  }

  function clearPreviewClock(): void {
    previewAt = null
    previewTz = null
    refresh()
    schedule()
  }

  function reset(): void {
    pref = defaultPref()
    save()
    refresh()
    schedule()
  }

  function dispose(): void {
    if (timer !== undefined && hasTimers()) clearTimeout(timer)
    timer = undefined
    if (visibilityBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
    visibilityBound = false
    listeners.clear()
  }

  return {
    getState: () => ({ pref, resolved, custom, capabilities: capabilities() }),
    getPref: () => pref,
    getResolved: () => resolved,
    getCustomization: () => custom,
    getCapabilities: capabilities,
    getDeepLink: currentDeepLink,
    activeTimezone,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    init,
    refresh,
    setCustomization,
    setMode,
    setSkin,
    setBase,
    setTimezone,
    setPreviewClock,
    clearPreviewClock,
    reset,
    dispose,
  }
}
