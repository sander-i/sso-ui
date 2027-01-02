// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/* ------------------------------------------------------------------
 * 由 tokens.json 生成，请勿手改。
 * 生成命令：pnpm --filter @keystone/tokens build
 * 版本：0.1.0
 * ------------------------------------------------------------------ */

export const meta = {
  "name": "@keystone/tokens",
  "version": "0.1.0",
  "rule": "唯一令牌源。flat dotted key -> CSS 变量 --ds-<key>。共享层禁止出现任何布局/页面/平台词汇。",
  "future": "skins.* 的结构与阶段二 runtime-core 的 Skin 类型一致，届时直接复用。"
} as const

export const shared = {
  "font.sans": "\"Inter\", \"PingFang SC\", \"Microsoft YaHei\", \"Segoe UI\", system-ui, sans-serif",
  "font.mono": "\"JetBrains Mono\", Consolas, Monaco, monospace",
  "font.weight.regular": "400",
  "font.weight.medium": "500",
  "font.weight.semibold": "600",
  "space.1": "4px",
  "space.2": "8px",
  "space.3": "12px",
  "space.4": "16px",
  "space.5": "24px",
  "space.6": "32px",
  "space.7": "48px",
  "space.8": "64px",
  "radius.sm": "6px",
  "radius.md": "10px",
  "radius.lg": "16px",
  "radius.xl": "22px",
  "radius.full": "999px",
  "text.xs": "0.75rem",
  "text.sm": "0.8125rem",
  "text.base": "0.875rem",
  "text.lg": "1rem",
  "text.xl": "1.25rem",
  "text.2xl": "1.75rem",
  "text.3xl": "2.125rem",
  "leading.tight": "1.25",
  "leading.normal": "1.5",
  "motion.fast": "120ms",
  "motion.base": "180ms",
  "motion.slow": "320ms",
  "motion.ease": "cubic-bezier(.22,.61,.36,1)",
  "border.width": "1px",
  "z.sticky": "100",
  "z.overlay": "1000",
  "z.toast": "2000",
  "size.control-touch": "44px"
} as const
export const density = {
  "compact": {
    "size.control": "28px",
    "size.control-sm": "24px",
    "size.control-lg": "34px",
    "size.inset": "16px",
    "size.gap": "8px",
    "size.card-pad": "12px",
    "size.row": "34px"
  },
  "regular": {
    "size.control": "32px",
    "size.control-sm": "26px",
    "size.control-lg": "40px",
    "size.inset": "20px",
    "size.gap": "12px",
    "size.card-pad": "16px",
    "size.row": "42px"
  },
  "comfy": {
    "size.control": "38px",
    "size.control-sm": "32px",
    "size.control-lg": "48px",
    "size.inset": "24px",
    "size.gap": "16px",
    "size.card-pad": "20px",
    "size.row": "50px"
  }
} as const
export const base = {
  "light": {
    "color.bg": "#eef4fd",
    "color.bg-subtle": "#e6eefb",
    "color.surface": "#ffffff",
    "color.surface-raised": "#ffffff",
    "color.surface-sunken": "#f4f7fc",
    "color.overlay": "rgba(15,32,53,.42)",
    "color.border": "rgba(29,78,148,.14)",
    "color.border-strong": "rgba(23,105,224,.38)",
    "color.divider": "rgba(29,78,148,.09)",
    "color.text": "#0f2035",
    "color.text-muted": "#4b6079",
    "color.text-subtle": "#7d90a8",
    "color.text-inverse": "#ffffff",
    "color.accent": "#1769e0",
    "color.accent-hover": "#1257bd",
    "color.accent-soft": "rgba(23,105,224,.12)",
    "color.accent-contrast": "#ffffff",
    "color.success": "#12855a",
    "color.success-soft": "rgba(18,133,90,.12)",
    "color.warning": "#a35f00",
    "color.warning-soft": "rgba(178,106,0,.12)",
    "color.danger": "#c22d3e",
    "color.danger-soft": "rgba(194,45,62,.12)",
    "color.info": "#0e7f9f",
    "color.ring": "rgba(23,105,224,.32)",
    "shadow.sm": "0 1px 2px rgba(15,45,90,.06), 0 1px 3px rgba(15,45,90,.08)",
    "shadow.md": "0 4px 12px rgba(15,45,90,.10), 0 2px 4px rgba(15,45,90,.06)",
    "shadow.lg": "0 12px 32px rgba(15,45,90,.14), 0 4px 8px rgba(15,45,90,.08)"
  },
  "dark": {
    "color.bg": "#101827",
    "color.bg-subtle": "#141d2e",
    "color.surface": "#1a2536",
    "color.surface-raised": "#223047",
    "color.surface-sunken": "#0b1220",
    "color.overlay": "rgba(2,6,14,.62)",
    "color.border": "rgba(140,175,230,.24)",
    "color.border-strong": "rgba(110,170,255,.55)",
    "color.divider": "rgba(140,175,230,.14)",
    "color.text": "#eaf2ff",
    "color.text-muted": "#b4c6de",
    "color.text-subtle": "#8ba0bd",
    "color.text-inverse": "#0b1220",
    "color.accent": "#4d8dff",
    "color.accent-hover": "#6ba0ff",
    "color.accent-soft": "rgba(77,141,255,.14)",
    "color.accent-contrast": "#06101f",
    "color.success": "#35c48a",
    "color.success-soft": "rgba(53,196,138,.14)",
    "color.warning": "#e0a33e",
    "color.warning-soft": "rgba(224,163,62,.14)",
    "color.danger": "#ff6b7a",
    "color.danger-soft": "rgba(255,107,122,.14)",
    "color.info": "#4dd0e1",
    "color.ring": "rgba(77,141,255,.38)",
    "shadow.sm": "0 1px 2px rgba(0,0,0,.40)",
    "shadow.md": "0 6px 18px rgba(0,0,0,.42)",
    "shadow.lg": "0 16px 40px rgba(0,0,0,.50)"
  }
} as const
export const skins = {
  "default": {
    "name": "默认蓝",
    "light": {},
    "dark": {}
  }
} as const

export const tokens = { meta, shared, density, base, skins } as const

export type ThemeName = keyof typeof base
export type DensityName = keyof typeof density
export type SkinName = keyof typeof skins

type DensityTokenKey = {
  [K in DensityName]: keyof (typeof density)[K]
}[DensityName]
type SkinTokenKey = {
  [K in SkinName]: keyof (typeof skins)[K]['light'] | keyof (typeof skins)[K]['dark']
}[SkinName]

export type TokenKey =
  | keyof typeof shared
  | keyof (typeof base)['light']
  | DensityTokenKey
  | SkinTokenKey

/** color.accent-soft -> --ds-color-accent-soft */
export const cssVar = (key: TokenKey): `--ds-${string}` =>
  `--ds-${key.replace(/\./g, '-')}`
