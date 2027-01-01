// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * 把目标 URL 的 path/search/hash 重建到当前 origin 上。
 * pathname 以 `//` 开头时，`new URL(pathname, origin)` 会把它当作协议相对地址
 * （`//evil.example/...` → host=evil.example），因此必须先把连续前导斜杠压成一个。
 */
function rebuildOnOrigin(target: URL): string {
  const path = target.pathname.replace(/^\/+/, '/')
  const url = new URL(path || '/', window.location.origin)
  url.search = target.search
  url.hash = target.hash
  return url.toString()
}

/**
 * 回跳地址安全解析（防开放重定向 / token 外泄）。
 *
 * 只接受两类目标：
 * 1. 含 `/oauth/authorize` 的授权地址——统一归一到当前站点同源，避免后端 public-base-url
 *    与访问域不一致导致回跳失败；
 * 2. 与当前站点同源的地址。
 *
 * 其余（跨站、`javascript:` / `data:`、协议相对地址等）一律返回 null。
 * 注意：只把 pathname/search/hash 重建到当前 origin，绝不回拼原始字符串——
 * 否则 `javascript:@evil.com/oauth/authorize` 会被拼成 `https://site@evil.com/...`，
 * 浏览器把 `site@` 当 userinfo，实际跳到 evil.com。
 */
export function resolveRedirect(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length === 0) return null
  let target: URL
  try {
    target = new URL(raw, window.location.origin)
  } catch {
    return null
  }
  // 非 http(s) 一律拒绝（javascript: / data: 等）
  if (target.protocol !== 'http:' && target.protocol !== 'https:') return null
  if (target.pathname.includes('/oauth/authorize')) return rebuildOnOrigin(target)
  if (target.origin === window.location.origin) return rebuildOnOrigin(target)
  return null
}

/** 在安全回跳地址上追加 token（URL API 拼接，避免 `&token=` 拼坏无 query 的地址） */
export function appendToken(raw: unknown, token: string): string | null {
  const target = resolveRedirect(raw)
  if (!target) return null
  try {
    const url = new URL(target)
    url.searchParams.set('token', token)
    return url.toString()
  } catch {
    return null
  }
}
