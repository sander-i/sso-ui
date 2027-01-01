// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * 请求地址前缀替换。
 *
 * 业务代码里写死 `/sso/...`、`/am/...`（依赖同源代理）。部署到不同域名时，
 * 由 `/app-config.js` 提供 ssoBasePath / amBasePath，在请求拦截器里替换前缀，
 * 不改动任何 API 调用点。
 */
export const DEFAULT_SSO_PREFIX = '/sso'
export const DEFAULT_AM_PREFIX = '/am'

function matchesPrefix(url: string, prefix: string): boolean {
  return url === prefix || url.startsWith(prefix + '/') || url.startsWith(prefix + '?')
}

/**
 * 把以默认前缀开头的地址替换成运行时基地址；其它地址原样返回。
 * 只匹配完整路径段，避免 `/ssomething`、`/amount` 被误替换。
 */
export function applyBasePrefix(url: string, ssoBase: string, amBase: string): string {
  if (matchesPrefix(url, DEFAULT_SSO_PREFIX)) {
    return ssoBase + url.slice(DEFAULT_SSO_PREFIX.length)
  }
  if (matchesPrefix(url, DEFAULT_AM_PREFIX)) {
    return amBase + url.slice(DEFAULT_AM_PREFIX.length)
  }
  return url
}
