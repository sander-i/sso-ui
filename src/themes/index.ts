// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * 兼容层：旧页面仍从 '@/themes' 取 initTheme / ThemeToggle。
 * T2 用 ThemeControl 替换 ThemeToggle 后可删除本文件。
 */
import { currentTheme, initTheme, pref, resolved, setBase, setMode } from './themeStore'

export type Theme = 'auto' | 'light' | 'dark'

export const selectedTheme = currentTheme
export { initTheme, pref, resolved, setBase, setMode }

export function toggleTheme(): void {
  const theme = selectedTheme.value
  if (theme === 'auto') setBase('light')
  else if (theme === 'light') setBase('dark')
  else setMode('auto')
}
