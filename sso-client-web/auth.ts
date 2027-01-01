// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

// sso-client-web 核心：createSsoAuth
// 接入方只需：复制本目录 -> createSsoAuth 配置 -> 路由守卫挂钩 -> axios 挂载
import { ref, type Ref } from 'vue'
import type { SsoUser } from './sso'
import type { RBody, SsoAuth, SsoAuthConfig, SsoRequestLike } from './types'
import { fetchWithTimeout } from './fetch-timeout'

// 静默重登超时（毫秒）：整条授权链超时视为失败，回退跳转
const SILENT_TIMEOUT_MS = 8000
// 401 跳转防抖窗口：跳转发起后该窗口内的并发 401 不再重复跳转
const REDIRECT_DEBOUNCE_MS = 10000

// 默认请求实现：fetch + credentials: 'include'（同源经代理访问后端 SDK 端点）
// 超时兜底：/me 挂死会阻塞路由守卫（router.beforeEach 会一直等待）
const REQUEST_TIMEOUT_MS = 15000
const defaultRequest: SsoRequestLike = {
  async get(url: string) {
    return fetchWithTimeout(
      url,
      { credentials: 'include' },
      REQUEST_TIMEOUT_MS,
      (resp) => resp.json()
    )
  },
  async post(url: string) {
    return fetchWithTimeout(
      url,
      { method: 'POST', credentials: 'include' },
      REQUEST_TIMEOUT_MS,
      (resp) => resp.json()
    )
  }
}

// 兼容两种响应形态：① 原生 R 体 {success,data}；② axios 包装 {data: R 体}
function normalizeR<T>(res: any): RBody<T> {
  if (res && typeof res === 'object') {
    if ('success' in res) return res as RBody<T>
    const inner = res.data
    if (inner && typeof inner === 'object' && 'success' in inner) return inner as RBody<T>
  }
  return { success: false }
}

// 权限提取：兼容 ['code'] 与 [{code:'x'}]
function extractPermissions(raw: any): string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item) => {
      if (typeof item === 'string') return item
      if (item && typeof item === 'object' && typeof item.code === 'string') return item.code
      return ''
    })
    .filter((code) => code !== '')
}

export function createSsoAuth<TProfile = SsoUser>(config: SsoAuthConfig<TProfile>): SsoAuth<TProfile> {
  const loginPath = config.loginPath ?? '/sso/login'
  const logoutPath = config.logoutPath ?? '/sso/logout'
  // 未显式配置时按 logoutPath 派生（适配带前缀的挂载，如 /am/sso/logout -> /am/sso/logout/global）
  const logoutGlobalPath = config.logoutGlobalPath ?? (logoutPath + '/global')
  const mePath = config.mePath ?? '/sso/me'
  const prefix = config.storagePrefix ?? 'sso'
  const request = config.request ?? defaultRequest
  const onProfile = config.onProfile
  const fallbackPath = config.fallbackPath ?? '/'

  const kToken = prefix + 'Token'
  const kPermissions = prefix + 'Permissions'
  const kUserProfile = prefix + 'UserProfile'
  const kSessionVerified = prefix + 'SessionVerified'

  // 401 跳转防抖：并发请求同时 401 只跳一次
  let redirecting = false

  // 静默重登单次飞行：并发 401 共享同一条授权链
  let silentInFlight: Promise<boolean> | null = null

  function readUserProfile(): TProfile | null {
    const raw = localStorage.getItem(kUserProfile)
    if (!raw) return null
    try {
      return JSON.parse(raw) as TProfile
    } catch {
      return null
    }
  }

  const userProfileRef = ref<TProfile | null>(readUserProfile()) as unknown as Ref<TProfile | null>

  function getToken(): string | null {
    return localStorage.getItem(kToken)
  }

  function setToken(value: string | null): void {
    if (value) {
      localStorage.setItem(kToken, value)
    } else {
      localStorage.removeItem(kToken)
    }
  }

  function getPermissions(): string[] {
    const raw = localStorage.getItem(kPermissions)
    return raw ? raw.split(',').filter((code) => code !== '') : []
  }

  function setPermissions(value: any): void {
    if (value == null) {
      localStorage.removeItem(kPermissions)
      return
    }
    localStorage.setItem(kPermissions, extractPermissions(value).join(','))
  }

  function getUserProfile(): TProfile | null {
    return userProfileRef.value
  }

  function setUserProfile(value: TProfile | null): void {
    userProfileRef.value = value
    if (value) {
      localStorage.setItem(kUserProfile, JSON.stringify(value))
    } else {
      localStorage.removeItem(kUserProfile)
    }
  }

  function getSessionVerified(): boolean {
    return sessionStorage.getItem(kSessionVerified) === 'true'
  }

  function setSessionVerified(verified: boolean): void {
    sessionStorage.setItem(kSessionVerified, String(verified))
  }

  function clearSession(): void {
    localStorage.removeItem(kToken)
    localStorage.removeItem(kPermissions)
    localStorage.removeItem(kUserProfile)
    sessionStorage.removeItem(kSessionVerified)
    userProfileRef.value = null
  }

  function redirectToSso(redirectPath: string = '/'): void {
    window.location.href = `${window.location.origin}${loginPath}?redirect=${encodeURIComponent(redirectPath)}`
  }

  // 静默重登：借 SSO 会话在 JS 层跟随完整授权链（login -> authorize -> callback -> me），
  // 全程无 document 导航；成功则本端会话已重建，返回 true。
  // 失败（SSO 会话失效 / 跨站不可读响应）返回 false，由调用方回退原跳转链。
  async function doSilentLogin(): Promise<boolean> {
    const url = `${window.location.origin}${loginPath}?redirect=${encodeURIComponent(mePath)}`
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    const timer = controller ? window.setTimeout(() => controller.abort(), SILENT_TIMEOUT_MS) : undefined
    try {
      // 阶段一：no-cors 跟随整条授权链。响应不可读（opaque）无妨——链上各跳的 Set-Cookie 照常生效，
      // 服务端会借 SSO 会话重建本端本地会话。不能用 cors 模式：链中跨源跳（SSO 8443）之后，
      // 回调与 /me 的同源响应也会被按跨源校验，缺少 ACAO 会被直接拦截（Chrome 实测）。
      await fetch(url, {
        credentials: 'include',
        mode: 'no-cors',
        redirect: 'follow',
        signal: controller ? controller.signal : undefined
      })
      // 阶段二：同源探测 /me 判定结果（SDK 未登录返回 HTTP 200 + 业务码，必须读 body 而非 status）
      const resp = await fetch(mePath, {
        credentials: 'include',
        signal: controller ? controller.signal : undefined
      })
      if (!resp.ok) return false
      if (!(resp.headers.get('content-type') || '').toLowerCase().includes('json')) return false
      const body = normalizeR<SsoUser>(await resp.json())
      if (!body.success || !body.data) return false
      applyMe(body.data)
      return true
    } catch (e) {
      console.warn('[sso] 静默重登失败（SSO 会话失效、不可达或跨站受限），回退跳转链', e)
      return false
    } finally {
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }

  /** 静默重登（单次飞行）：并发调用共享同一条进行中的链 */
  function silentLogin(): Promise<boolean> {
    if (!silentInFlight) {
      silentInFlight = doSilentLogin().finally(() => {
        silentInFlight = null
      })
    }
    return silentInFlight
  }

  // 区分两类结果：传输层失败（网络错误 / 超时中断 / 非 JSON 响应）返回 null；
  // 服务端已给出业务响应（含 {success:false}）返回对象——只有后者能证明会话失效。
  async function fetchMe(): Promise<RBody<SsoUser> | null> {
    try {
      return normalizeR<SsoUser>(await request.get(mePath))
    } catch (e) {
      console.warn('[sso] 获取当前用户失败', e)
      return null
    }
  }

  // 用 /me 返回的原始数据写入本地会话（资料映射由 onProfile 决定）
  function applyMe(rawData: SsoUser): void {
    const profile = onProfile ? onProfile(rawData) : (rawData as unknown as TProfile)
    setToken(rawData.userId != null ? String(rawData.userId) : '')
    setPermissions((profile as any)?.permissions)
    setUserProfile(profile)
    setSessionVerified(true)
  }

  async function verifyLogin(): Promise<boolean> {
    const res = await fetchMe()
    if (!res) {
      // 传输层失败（网络错误 / 超时中断 / 非 JSON 响应）不能证明会话失效：
      // 已有本地登录标记时放行本次导航（守卫下次仍会重新校验），避免慢后端把有效会话踢下线；
      // 无本地会话时按未登录处理，但不主动清除会话。
      return getToken() !== null
    }
    if (!res.success || !res.data) {
      // 仅当服务端明确返回失败（如 {success:false}）才清除本地认证信息
      console.log('[sso] 验证失败，清除认证信息')
      clearSession()
      return false
    }
    applyMe(res.data)
    return true
  }

  async function refreshMe(): Promise<TProfile | null> {
    const res = await fetchMe()
    if (!res || !res.success || !res.data) return null
    applyMe(res.data)
    return userProfileRef.value
  }

  async function logout(options?: { mode?: 'local' | 'global'; fallback?: () => void }): Promise<void> {
    const mode = options?.mode ?? 'global'
    let ssoLogoutUrl = ''
    try {
      const path = mode === 'global' ? logoutGlobalPath : logoutPath
      const res = normalizeR<{ ssoLogoutUrl?: string }>(await request.post(path))
      if (res.success && res.data) {
        ssoLogoutUrl = res.data.ssoLogoutUrl || ''
      }
    } catch (e) {
      console.error('[sso] 退出登录时发生错误', e)
    }
    clearSession()
    if (mode === 'global' && ssoLogoutUrl) {
      window.location.href = ssoLogoutUrl
      return
    }
    if (options?.fallback) {
      options.fallback()
      return
    }
    if (mode === 'local') {
      return
    }
    window.location.href = fallbackPath
  }

  // 认证失效统一处理（axios 401 / 路由守卫共用）
  // 返回是否由本次调用触发跳转（防抖期内返回 false）
  function handleAuthFailure(): boolean {
    clearSession()
    if (redirecting) return false
    redirecting = true
    // 跳转被拦截（beforeunload / SPA 守卫）或目标不可达时页面不会卸载，
    // 复位防抖标记，避免此后所有 401 都被静默吞掉
    window.setTimeout(() => { redirecting = false }, REDIRECT_DEBOUNCE_MS)
    redirectToSso('/')
    return true
  }

  return {
    userProfileRef,
    getToken,
    setToken,
    getPermissions,
    setPermissions,
    getUserProfile,
    setUserProfile,
    getSessionVerified,
    setSessionVerified,
    clearSession,
    redirectToSso,
    fetchMe,
    verifyLogin,
    refreshMe,
    logout,
    handleAuthFailure,
    silentLogin
  }
}
