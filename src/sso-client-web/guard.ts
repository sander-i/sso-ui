// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

// sso-client-web 路由守卫模板（vue-router 4）
import type { SsoAuth } from './types'

export interface SsoRouteLike {
  path: string
  fullPath: string
  meta?: Record<string, any>
}

export interface SsoGuardOptions {
  /** 该路由是否需要登录（默认全部需要；可用 meta.public 豁免） */
  requiresAuth?: (to: SsoRouteLike) => boolean
  /** 该路由要求的权限码（全部满足才放行） */
  permissions?: (to: SsoRouteLike) => string[]
  /** 拒绝时的自定义处理（默认：未登录跳 SSO；无权限跳 forbiddenPath） */
  onDenied?: (to: SsoRouteLike, reason: 'unauthenticated' | 'forbidden') => void
  /** 无权限时的跳转路径（默认 /unauthorized，与 sso-ui 路由表一致） */
  forbiddenPath?: string
}

export function createSsoGuard(ssoAuth: SsoAuth, options: SsoGuardOptions = {}) {
  const forbiddenPath = options.forbiddenPath ?? '/unauthorized'
  return async (to: SsoRouteLike): Promise<boolean> => {
    const requiresAuth = options.requiresAuth ? options.requiresAuth(to) : true
    if (!requiresAuth) return true

    // 会话验证标记按浏览器会话缓存，避免每次路由跳转都请求 /me
    if (!ssoAuth.getSessionVerified()) {
      const ok = await ssoAuth.verifyLogin()
      if (!ok) {
        if (options.onDenied) {
          options.onDenied(to, 'unauthenticated')
        } else {
          ssoAuth.redirectToSso(to.fullPath)
        }
        return false
      }
    }

    const required = options.permissions ? options.permissions(to) : []
    if (required.length) {
      const granted = ssoAuth.getPermissions()
      const missed = required.filter((code) => !granted.includes(code))
      if (missed.length) {
        if (options.onDenied) {
          options.onDenied(to, 'forbidden')
        } else {
          window.location.href = forbiddenPath
        }
        return false
      }
    }
    return true
  }
}
