// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * @keystone/runtime-web —— 桌面端 apply 层
 *
 * 阶段一（M1–M2）：主题值由 tokens.css 的静态块提供，本包只负责
 *   ① 导出防闪脚本字符串（由各仓内联进 <head>）
 *   ② 预留 applyTheme() 调用点
 *
 * 阶段二（M3）：新增 `applyResolved()` / `bindController()`，把
 * `@keystone/runtime-core` 的解析结果写进 dataset / setProperty。
 * 变量名与选择器形状不变，组件零改动（docs/01-design.md §7.1、§7.3 决定 4）。
 * `applyTheme()` 的旧语义保持不动，已接入的 4 个仓无需改调用点。
 */
import type { AssetVarMap, Resolved, ThemeController } from '@keystone/runtime-core'

export type ThemeMode = 'light' | 'dark'

export interface ThemeState {
  theme: ThemeMode
  skin: string
  density: string
}

/** 防闪脚本与运行时共用的存储键；改动需同步所有仓的 <head> 内联脚本 */
export const THEME_STORAGE_KEY = 'ks-theme'

/** 作用点属性名定死（docs/01-design.md §7.3 决定 2） */
export const THEME_ATTRS = ['theme', 'skin', 'density'] as const

const DEFAULTS: ThemeState = {
  theme: 'light',
  skin: 'default',
  density: 'regular',
}

function getRoot(): HTMLElement | null {
  return typeof document === 'undefined' ? null : document.documentElement
}

/**
 * 回读当前作用点上的主题状态。缺省值：
 * theme=light / skin=default / density=regular。
 */
export function readThemeState(root: HTMLElement | null = getRoot()): ThemeState {
  if (!root) return { ...DEFAULTS }
  const ds = root.dataset
  return {
    theme: ds.theme === 'dark' ? 'dark' : 'light',
    skin: ds.skin || DEFAULTS.skin,
    density: ds.density || DEFAULTS.density,
  }
}

/**
 * 阶段一空实现：不写 DOM，只返回「当前状态叠加本次入参」的结果。
 * 阶段二在此写入 root.dataset 与 setProperty，调用点不变。
 */
export function applyTheme(
  patch: Partial<ThemeState> = {},
  root: HTMLElement | null = getRoot(),
): ThemeState {
  const next: ThemeState = { ...readThemeState(root), ...patch }
  return next
}

/**
 * 防闪脚本（docs/01-design.md §7.4）。
 * 由构建/模板阶段内联进 <head>，必须早于首次绘制与业务样式之外的其他脚本。
 * 优先级：有效 URL 深链 > manual 偏好 / 旧裸字符串 > 时区昼夜 > 系统偏好（Intl 失败时）。
 *
 * localStorage 兼容两种存储形态（0.4.0 起）：
 *   - `createThemeController()` 的 `save()` 写入的 JSON：manual 取 `.base` / `.skin`；
 *     auto 不采信上次解析结果，按偏好时区现算昼夜，skin 留给 URL / 平台运行时；
 *   - 旧版裸字符串 `light` / `dark`：按底色处理。
 * JSON 解析失败、结果不是普通对象时按裸字符串处理；两者都取不到才回落系统偏好。
 */
export const themeInitScript = `(function () {
  try {
    var q = new URLSearchParams(location.search);
    var raw = null;
    try { raw = localStorage.getItem('${THEME_STORAGE_KEY}'); } catch (e) {}
    var parsed = null;
    var parsedOk = false;
    if (raw) {
      try { parsed = JSON.parse(raw); parsedOk = true; } catch (e) {}
    }
    var stored = parsedOk && parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : null;
    var bare = stored ? '' : (parsedOk && typeof parsed === 'string' ? parsed : raw);
    var t = q.get('theme');
    if (t !== 'light' && t !== 'dark') t = null;
    var timezone = stored && typeof stored.timezone === 'string' ? stored.timezone : null;
    if (stored && stored.mode === 'manual') {
      if (!t && (stored.base === 'light' || stored.base === 'dark')) t = stored.base;
    }
    if (!t && (bare === 'light' || bare === 'dark')) t = bare;
    if (!t) {
      try {
        var tz = timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Shanghai';
        var hour = Number(new Intl.DateTimeFormat('en-GB', {
          timeZone: tz, hour: '2-digit', hour12: false, hourCycle: 'h23'
        }).format(new Date()));
        t = (hour >= 6 && hour < 18) ? 'light' : 'dark';
      } catch (e) {
        t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
    }
    if (t !== 'light' && t !== 'dark') t = 'light';
    document.documentElement.dataset.theme = t;
    var s = q.get('skin') || (stored && stored.mode === 'manual' && typeof stored.skin === 'string' ? stored.skin : '');
    if (s) document.documentElement.dataset.skin = s;
    var d = q.get('density');
    if (d) document.documentElement.dataset.density = d;
  } catch (e) {}
})();`

/** 便于模板拼接：返回带 <script> 标签的内联片段 */
export function getThemeInitTag(): string {
  return `<script>${themeInitScript}</script>`
}

// ───────────────────────── 阶段二：Resolved → DOM ─────────────────────────

export interface ApplyResolvedOptions {
  root?: HTMLElement | null
  /** 资产键 → CSS 变量名；不传则不写背景/左图变量 */
  assetVars?: AssetVarMap
  /** 写入 `data-client`；缺省 `default` */
  clientId?: string | null
  /** 品牌 favicon 地址；空串表示移除 */
  favicon?: string
  /**
   * favicon `<link>` 的标记属性（dataset 键）。
   * 默认 `ksFavicon` → `link[data-ks-favicon]`；sso-ui 传 `ssoFavicon` 沿用旧标记。
   */
  faviconAttr?: string
  /** 显式指定「上次写入」集合（一般不用，测试或自定义挂载点用） */
  applied?: Set<string>
}

/** 每个根元素上次写入的变量名集合：用于「先删后加」，避免旧变量残留 */
const appliedByRoot = new WeakMap<HTMLElement, Set<string>>()

function kebabCase(name: string): string {
  return name.replace(/[A-Z]/g, m => `-${m.toLowerCase()}`)
}

function setFavicon(href: string, attr: string): void {
  if (typeof document === 'undefined') return
  const marker = `data-${kebabCase(attr)}`
  let link = document.querySelector<HTMLLinkElement>(`link[${marker}]`)
  if (!href) {
    if (link) link.remove()
    return
  }
  if (!link) {
    link = document.createElement('link')
    link.rel = 'icon'
    link.setAttribute(marker, '')
    document.head.appendChild(link)
  }
  link.href = href
}

/**
 * 把一次解析结果应用到 DOM。
 *
 * - `dataset.theme` / `dataset.skin` / `dataset.tz` / `dataset.client` 与 §7.3 决定 2 一致
 * - 令牌按「先删后加」写入：对比上次写入的变量名集合，移除已消失的项
 * - `assets` 经 `assetVars` 映射后与令牌一起管理，同样支持删除
 */
export function applyResolved(resolved: Resolved, options: ApplyResolvedOptions = {}): void {
  const root = options.root === undefined ? getRoot() : options.root
  if (!root) return

  root.dataset.theme = resolved.base
  root.dataset.skin = resolved.skin
  root.dataset.tz = resolved.tz
  root.dataset.client = options.clientId || 'default'

  const vars: Record<string, string> = { ...resolved.tokens }
  if (options.assetVars) {
    for (const key of ['backgroundImage', 'backgroundSize', 'backgroundColor', 'leftImage'] as const) {
      const name = options.assetVars[key]
      const value = resolved.assets[key]
      if (name && value) vars[name] = value
    }
  }

  const previous = options.applied ?? appliedByRoot.get(root) ?? new Set<string>()
  const next = new Set(Object.keys(vars))
  for (const name of previous) {
    if (!next.has(name)) root.style.removeProperty(name)
  }
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value)

  if (options.applied) {
    options.applied.clear()
    for (const name of next) options.applied.add(name)
  } else {
    appliedByRoot.set(root, next)
  }

  setFavicon(options.favicon ?? '', options.faviconAttr ?? 'ksFavicon')
}

export interface BindControllerOptions {
  /** 每次写入时取根元素；默认 `document.documentElement` */
  root?: () => HTMLElement | null
  assetVars?: AssetVarMap
  faviconAttr?: string
}

/**
 * 把控制器与 DOM 绑定：立即写一次，之后每次解析结果变化重写。
 * 返回解除绑定的函数（不销毁控制器本身）。
 */
export function bindController(
  controller: ThemeController,
  options: BindControllerOptions = {},
): () => void {
  const root = options.root ?? getRoot
  const apply = (): void => {
    const custom = controller.getCustomization()
    applyResolved(controller.getResolved(), {
      root: root(),
      assetVars: options.assetVars,
      clientId: custom?.clientId ?? null,
      favicon: custom?.brand?.favicon ?? '',
      faviconAttr: options.faviconAttr,
    })
  }
  apply()
  return controller.subscribe(apply)
}
