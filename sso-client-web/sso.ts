// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

// sso-client-web 前端接入助手（随接入包分发）
// 用法：
//   import { createSsoWeb } from '@/sso/sso'
//   const sso = createSsoWeb()
//   sso.redirectToSso('/dashboard') // 路由守卫/登录页中跳转
//   await sso.fetchMe()             // 登录态校验
//   await sso.logout()              // 退出：清本地会话并跳 SSO 登出
//
// 注意：所有请求带 credentials: 'include'；路径为经网关/代理后的实际访问路径

export interface SsoWebOptions {
  /** SDK 登录入口路径，默认 /sso/login */
  loginPath?: string
  /** SDK 登出接口路径，默认 /sso/logout */
  logoutPath?: string
  /** SDK 当前用户接口路径，默认 /sso/me */
  mePath?: string
}

export interface SsoUser {
  userId: string
  account: string
  name: string
  profile: Record<string, unknown>
}

interface RBody<T> {
  success?: boolean
  data?: T
}

export function createSsoWeb(options: SsoWebOptions = {}) {
  const loginPath = options.loginPath ?? '/sso/login'
  const logoutPath = options.logoutPath ?? '/sso/logout'
  const mePath = options.mePath ?? '/sso/me'

  function redirectToSso(returnPath?: string) {
    const fallback = window.location.pathname + window.location.search
    const target = returnPath && returnPath.startsWith('/') ? returnPath : fallback
    window.location.href = `${loginPath}?redirect=${encodeURIComponent(target)}`
  }

  async function fetchMe(): Promise<SsoUser | null> {
    try {
      const resp = await fetch(mePath, { credentials: 'include' })
      if (!resp.ok) {
        return null
      }
      const body = (await resp.json()) as RBody<SsoUser>
      return body && body.success && body.data ? body.data : null
    } catch (e) {
      return null
    }
  }

  async function logout(): Promise<void> {
    try {
      const resp = await fetch(logoutPath, { method: 'POST', credentials: 'include' })
      const body = (await resp.json()) as RBody<{ ssoLogoutUrl?: string }>
      const url = body && body.success && body.data ? body.data.ssoLogoutUrl : ''
      window.location.href = url || '/'
    } catch (e) {
      window.location.href = '/'
    }
  }

  return { redirectToSso, fetchMe, logout }
}
