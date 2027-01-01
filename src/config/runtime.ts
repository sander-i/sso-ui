// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * 运行时配置读取。
 *
 * 优先级：window.__APP_CONFIG__（部署后可直接改 public/app-config.js）
 *        > import.meta.env.VITE_*（构建期）
 *        > 调用方传入的默认值
 */
export interface AppRuntimeConfig {
  ssoLoginEndpoint?: string
  ssoBasePath?: string
  ssoPreviewUrl?: string
  amBasePath?: string
  guardBasePath?: string
}

declare global {
  interface Window {
    __APP_CONFIG__?: AppRuntimeConfig
  }
}

export function getRuntimeConfig(): AppRuntimeConfig {
  if (typeof window === 'undefined') return {}
  const cfg = window.__APP_CONFIG__
  return cfg && typeof cfg === 'object' ? cfg : {}
}

/** 取运行时字符串；运行时值与构建期值都为空时返回 fallback */
export function runtimeString(
  key: keyof AppRuntimeConfig,
  buildTimeValue: string | undefined,
  fallback: string
): string {
  const runtimeValue = getRuntimeConfig()[key]
  if (typeof runtimeValue === 'string' && runtimeValue.trim() !== '') {
    return runtimeValue.trim()
  }
  if (typeof buildTimeValue === 'string' && buildTimeValue.trim() !== '') {
    return buildTimeValue.trim()
  }
  return fallback
}

/**
 * 归一化「基地址」：
 * - 以 "/" 开头：去掉尾部斜杠，根路径 "/" 保留
 * - http(s):// 开头：用 URL 解析（非法返回 null），保留 origin + path + search + hash，path 去尾斜杠
 * - 其它形态（相对裸串、javascript:、ftp: 等）：视为非法，返回 null
 */
function normalizeBaseUrl(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('/')) {
    if (/^\/+$/.test(trimmed)) return '/'
    return trimmed.replace(/\/+$/, '')
  }
  if (!/^https?:\/\//i.test(trimmed)) return null
  try {
    const url = new URL(trimmed)
    const path = url.pathname.replace(/\/+$/, '')
    return url.origin + path + url.search + url.hash
  } catch {
    return null
  }
}

/**
 * 读取并校验基地址：运行时 > 构建期 > fallback。
 * 非法值（非路径、非 http(s) URL）会被跳过并继续回退，避免把坏地址拼进请求。
 */
export function runtimePath(
  key: keyof AppRuntimeConfig,
  buildTimeValue: string | undefined,
  fallback: string
): string {
  const runtimeValue = getRuntimeConfig()[key]
  const candidates: Array<string | undefined> = [runtimeValue, buildTimeValue, fallback]
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue
    const normalized = normalizeBaseUrl(candidate)
    if (normalized !== null) return normalized
  }
  return fallback
}
