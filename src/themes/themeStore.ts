// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * 主题状态（Vue 适配层）。
 *
 * M3 起状态机在 `@keystone/runtime-core` 的 `createThemeController()` 里，
 * 本文件只负责：把控制器状态同步到 Vue ref/computed，并用 `@keystone/runtime-web`
 * 的 `applyResolved()` 写 DOM。
 *
 * 导出签名与旧实现逐字一致（19 个），所以其余 5 个消费文件无需改动。
 */
import { computed, ref, shallowRef } from 'vue'
import {
  assetTokenVars,
  createThemeController,
  deviceTimezone,
  parseDeepLink,
} from '@keystone/runtime-core'
import type {
  Base,
  ClientCustomization,
  Layout,
  Resolved,
  Skin as KeystoneSkin,
  ThemeCapabilities,
  UserPref,
} from '@keystone/runtime-core'
import { applyResolved } from '@keystone/runtime-web'
import type { Skin } from './holidays'
import { RESOLVE_OPTIONS, SSO_ASSET_VARS } from './resolve'

export const THEME_KEY = 'sso-theme'

const controller = createThemeController({
  storageKey: THEME_KEY,
  holidayResolver: RESOLVE_OPTIONS.holidayResolver,
  extraTokenVars: RESOLVE_OPTIONS.extraTokenVars,
  // URL 深链优先级最高，且只作用于本次会话（运行时核心统一处理，不写回存储）
  deepLink: () => parseDeepLink(typeof location === 'undefined' ? '' : location.search),
  onApply: () => sync(),
})

/** 旧实现把资产变量与令牌放在同一张表里；这里保持同样的对外形状 */
function withAssetTokens(resolved: Resolved): Resolved {
  const assets = assetTokenVars(resolved.assets, SSO_ASSET_VARS)
  return Object.keys(assets).length
    ? { ...resolved, tokens: { ...resolved.tokens, ...assets } }
    : resolved
}

export const pref = ref<UserPref>(controller.getPref())

export const resolved = ref<Resolved>({
  base: pref.value.base,
  skin: pref.value.skin,
  locked: false,
  policy: 'inherit',
  source: 'default',
  tz: deviceTimezone(),
  backgroundMode: 'photo',
  tokens: {},
  assets: {},
})

/** 兼容旧 ThemeToggle：auto / light / dark */
export const currentTheme = computed<'auto' | 'light' | 'dark'>(() =>
  pref.value.mode === 'auto' ? 'auto' : resolved.value.base,
)

/** 当前平台定制化（归一化后的 v2 结构） */
export const customization = shallowRef<ClientCustomization | null>(null)

/**
 * 时区选择功能已移除：清掉历史存储里的用户时区（sso-theme.timezone），
 * 统一按设备定位时区解析；浏览器取不到时由核心回落到 Asia/Shanghai。
 * 平台定制化里的时区（theme.timezone / autoSwitch.timezone）不受影响。
 */
if (controller.getPref().timezone) controller.setTimezone(undefined)

export const capabilities = computed<ThemeCapabilities>(() => {
  const theme = customization.value?.theme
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
})

export const brand = computed(() => customization.value?.brand ?? null)
export const layout = computed<Layout>(() => customization.value?.layout ?? 'split')

/** 控制器状态 → Vue refs */
function sync(): void {
  pref.value = controller.getPref()
  resolved.value = withAssetTokens(controller.getResolved())
  customization.value = controller.getCustomization()
}

/** 写 DOM：dataset 与 CSS 变量都由 runtime-web 负责，映射表沿用旧变量名 */
function applyDom(): void {
  const custom = controller.getCustomization()
  applyResolved(controller.getResolved(), {
    assetVars: SSO_ASSET_VARS,
    clientId: custom?.clientId ?? null,
    favicon: custom?.brand?.favicon ?? '',
    faviconAttr: 'ssoFavicon',
  })
}

controller.subscribe(applyDom)

export function activeTimezone(): string {
  return controller.activeTimezone()
}

/** 重新解析并应用；预览页通过 setPreviewClock 冻结时间 */
export function refreshTheme(now?: Date): Resolved {
  controller.refresh(now)
  return resolved.value
}

/** 定制化接入；传入 null 恢复纯用户主题（L1 令牌/能力随之中断） */
export function setCustomization(next: ClientCustomization | null): void {
  controller.setCustomization(next)
}

/** 预览 ?at= / ?tz=：冻结解析时间，时区覆盖平台时区 */
export function setPreviewClock(now: Date | null = null, tz?: string | null): void {
  controller.setPreviewClock(now, tz)
}

export function clearPreviewClock(): void {
  controller.clearPreviewClock()
}

export function initTheme(): void {
  controller.init()
}

/**
 * URL 深链（?theme=&skin=&density=）是会话级预览：运行时核心每次解析都会用它覆盖
 * 用户偏好，且明确不写回存储。用户一旦手动选主题，就必须把参数从地址栏移除，
 * 否则「点春节仍显示生日」——深链会在下一次 refresh 把 skin 覆盖回去。
 */
function dropDeepLink(): void {
  if (typeof location === 'undefined' || typeof history === 'undefined') return
  const q = new URLSearchParams(location.search)
  if (!q.has('theme') && !q.has('skin') && !q.has('density')) return
  q.delete('theme')
  q.delete('skin')
  q.delete('density')
  const search = q.toString()
  history.replaceState(
    history.state,
    '',
    location.pathname + (search ? `?${search}` : '') + location.hash,
  )
}

export function setMode(mode: UserPref['mode']): void {
  dropDeepLink()
  controller.setMode(mode)
}

export function setSkin(skin: Skin, base?: Base): void {
  dropDeepLink()
  // skin 可能是 sso-ui 应用层扩展的 `birthday`，runtime-core 0.2.0 的 Skin 类型尚未收录；
  // 控制器按字符串保存并原样返回，运行行为不变，仅此处做类型对齐。
  controller.setSkin(skin as KeystoneSkin, base)
}

export function setBase(base: Base): void {
  dropDeepLink()
  controller.setBase(base)
}

export function resetTheme(): void {
  dropDeepLink()
  controller.reset()
}
