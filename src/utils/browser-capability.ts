// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

import { ElMessage } from 'element-plus'

const CHECKS: Array<{ name: string; label: string; test: () => boolean }> = [
  { name: 'container', label: '容器查询', test: () => CSS.supports('container-type: inline-size') },
  { name: 'color-mix', label: '颜色混合', test: () => CSS.supports('color', 'color-mix(in srgb, red 50%, transparent)') },
  { name: 'dvh', label: '动态视口高度', test: () => CSS.supports('height', '100dvh') },
]

/** 当前浏览器缺失的 CSS 能力（中文标签）。CSS.supports 不存在时视为全部缺失。 */
export function missingCapabilities(): string[] {
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') {
    return CHECKS.map(c => c.label)
  }
  return CHECKS.filter(c => !c.test()).map(c => c.label)
}

/** 手机端（含 App 内嵌 WebView）不提示：终端用户无法自行升级系统 WebView，提示只会遮挡登录表单。 */
function isMobileClient(): boolean {
  if (window.location.pathname.startsWith('/app/login'))
    return true
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
}

/**
 * 低版本 WebView 一次性提示。
 *
 * 浏览器基线是 Chromium ≥ 111（@container / color-mix / dvh 都依赖它），
 * 低于此版本没有整页回退，只会静默降级；这里在启动时告知一次，避免用户以为是故障。
 * sessionStorage 去重：同一标签页只提示一次，刷新不重复打扰。
 */
export function warnUnsupportedBrowser(): void {
  if (isMobileClient())
    return
  const missing = missingCapabilities()
  if (!missing.length)
    return
  try {
    if (sessionStorage.getItem('sso-capability-warned') === '1')
      return
    sessionStorage.setItem('sso-capability-warned', '1')
  }
  catch {
    // 隐私模式 / 存储被禁用：忽略去重，仍提示一次
  }
  ElMessage.warning({
    message: `当前浏览器版本较低（缺少：${missing.join('、')}），部分视觉效果可能降级，建议升级系统 WebView。`,
    duration: 0,
    showClose: true,
  })
}
