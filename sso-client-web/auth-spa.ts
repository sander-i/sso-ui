// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

// sso-client-web 公共客户端（SPA）：OIDC 授权码 + PKCE（S256），无 client_secret
// 用法：createSsoSpaAuth({ clientId, redirectUri }) -> login() / handleCallback() / logout({ mode })
// 安全：access_token/refresh_token 存 sessionStorage（页面级）；刷新令牌走 RFC 7009 吊销；不支持 WebView

import { fetchWithTimeout } from './fetch-timeout'

export interface SsoSpaConfig {
  /** 注册应用获得的 client_id（clientType=web-spa） */
  clientId: string
  /** 注册的授权回调地址（完整 URL，须与 SSO 注册值完全一致） */
  redirectUri: string
  /** 登出后回跳地址（可选，须在 SSO 登出白名单内） */
  postLogoutRedirectUri?: string
  /** 请求 scope（默认 openid profile offline_access） */
  scope?: string
  /** SSO 基础地址（同源经网关反代时留空，直接请求相对 /oauth/* ） */
  serverUrl?: string
  authorizeEndpoint?: string
  tokenEndpoint?: string
  userinfoEndpoint?: string
  revocationEndpoint?: string
  endSessionEndpoint?: string
  /** sessionStorage 键前缀 */
  storagePrefix?: string
}

export interface SsoSpaAuth {
  /** 生成 PKCE(state/nonce) 后跳转 SSO 授权端点 */
  login(returnPath?: string): Promise<void>
  /** 回调页处理：校验 state/nonce 并换码，成功返回 true */
  handleCallback(search?: string): Promise<boolean>
  getAccessToken(): string | null
  getRefreshToken(): string | null
  getIdToken(): string | null
  getUser(): Record<string, any> | null
  fetchUserinfo(): Promise<Record<string, any> | null>
  refresh(): Promise<boolean>
  /** 登出：mode=global（默认）调 SSO end_session；mode=local 仅清当前端并吊销 refresh_token */
  logout(options?: { mode?: 'local' | 'global' }): Promise<void>
  clear(): void
  /** 回调返回地址（login 时记录，供业务回跳） */
  getReturnPath(): string
}

/** 字节数组转 base64url（无正则，避免转义歧义） */
function base64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).split('+').join('-').split('/').join('_').split('=').join('')
}

function base64UrlDecode(input: string): string {
  const normalized = input.split('-').join('+').split('_').join('/')
  const pad = (4 - (normalized.length % 4)) % 4
  const binary = atob(normalized + '='.repeat(pad))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new TextDecoder().decode(bytes)
}

function randomUrlSafe(length = 64): string {
  const buf = new Uint8Array(length)
  crypto.getRandomValues(buf)
  return base64Url(buf)
}

async function s256Challenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64Url(new Uint8Array(digest))
}

/** 仅解析 payload（不做验签，验签以 SSO 侧为准；此处只取 sub/nonce 等展示字段） */
function decodeJwtPayload(jwt: string): Record<string, any> | null {
  const parts = jwt.split('.')
  if (parts.length !== 3) return null
  try {
    return JSON.parse(base64UrlDecode(parts[1]))
  } catch {
    return null
  }
}

/** 请求超时（毫秒）：令牌交换 / 刷新 / 吊销都走网络，挂死时会一直阻塞调用方 */
const REQUEST_TIMEOUT_MS = 10000

/**
 * 回跳路径归一化：只保留站内目标。
 * 以站点 origin 为基准解析，同源绝对地址（如 login(window.location.href)）保留 pathname + search + hash；
 * URL 解析会顺带消灭 `//`、反斜杠、换行等开放重定向变体，仅真正跨站的地址回退为 '/'。
 */
function sanitizeReturnPath(raw: string): string {
  try {
    const origin = window.location.origin
    const url = new URL(raw, origin)
    if (url.origin !== origin) return '/'
    return url.pathname + url.search + url.hash
  } catch {
    return '/'
  }
}

export function createSsoSpaAuth(config: SsoSpaConfig): SsoSpaAuth {
  let serverUrl = config.serverUrl ?? ''
  while (serverUrl.endsWith('/')) {
    serverUrl = serverUrl.slice(0, -1)
  }
  const authorizeUrl = serverUrl + (config.authorizeEndpoint ?? '/oauth/authorize')
  const tokenUrl = serverUrl + (config.tokenEndpoint ?? '/oauth/token')
  const userinfoUrl = serverUrl + (config.userinfoEndpoint ?? '/oauth/userinfo')
  const revokeUrl = serverUrl + (config.revocationEndpoint ?? '/oauth/revoke')
  const endSessionUrl = serverUrl + (config.endSessionEndpoint ?? '/oauth/logout')
  const prefix = config.storagePrefix ?? 'sso_spa_'
  const scope = config.scope ?? 'openid profile offline_access'
  const kVerifier = prefix + 'verifier'
  const kState = prefix + 'state'
  const kNonce = prefix + 'nonce'
  const kReturn = prefix + 'return'
  const kAccess = prefix + 'access'
  const kRefresh = prefix + 'refresh'
  const kId = prefix + 'id'

  async function formPost(url: string, body: URLSearchParams): Promise<Record<string, any> | null> {
    try {
      const json = await fetchWithTimeout(
        url,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body.toString()
        },
        REQUEST_TIMEOUT_MS,
        async (resp) => {
          // 5xx 属服务端/网关故障，不能据此判定令牌失效：按传输失败返回 null
          if (resp.status >= 500) return null
          return resp.json()
        }
      )
      if (json && typeof json === 'object' && 'success' in json) {
        return json.data || null
      }
      return json || null
    } catch (e) {
      console.error('[sso-spa] 请求失败', e)
      return null
    }
  }

  async function login(returnPath: string = '/'): Promise<void> {
    const verifier = randomUrlSafe(64)
    const state = randomUrlSafe(24)
    const nonce = randomUrlSafe(24)
    sessionStorage.setItem(kVerifier, verifier)
    sessionStorage.setItem(kState, state)
    sessionStorage.setItem(kNonce, nonce)
    // 只记录站内相对路径：getReturnPath() 会原样交给 location.replace
    sessionStorage.setItem(kReturn, sanitizeReturnPath(returnPath))
    const params = new URLSearchParams()
    params.set('response_type', 'code')
    params.set('client_id', config.clientId)
    params.set('redirect_uri', config.redirectUri)
    params.set('scope', scope)
    params.set('state', state)
    params.set('nonce', nonce)
    params.set('code_challenge', await s256Challenge(verifier))
    params.set('code_challenge_method', 'S256')
    window.location.href = authorizeUrl + '?' + params.toString()
  }

  async function handleCallback(search?: string): Promise<boolean> {
    const query = new URLSearchParams(search ?? window.location.search)
    const code = query.get('code')
    const state = query.get('state')
    const expectedState = sessionStorage.getItem(kState)
    const verifier = sessionStorage.getItem(kVerifier)
    const nonce = sessionStorage.getItem(kNonce)
    if (!code || !state || !expectedState || state !== expectedState || !verifier) {
      console.warn('[sso-spa] state 校验失败')
      return false
    }
    const body = new URLSearchParams()
    body.set('grant_type', 'authorization_code')
    body.set('code', code)
    body.set('client_id', config.clientId)
    body.set('redirect_uri', config.redirectUri)
    body.set('code_verifier', verifier)
    const data = await formPost(tokenUrl, body)
    if (!data || !data.access_token) {
      console.warn('[sso-spa] 换取令牌失败')
      return false
    }
    if (data.id_token) {
      const claims = decodeJwtPayload(data.id_token)
      if (nonce && (!claims || claims.nonce !== nonce)) {
        console.warn('[sso-spa] nonce 校验失败')
        return false
      }
    }
    sessionStorage.setItem(kAccess, data.access_token)
    if (data.refresh_token) sessionStorage.setItem(kRefresh, data.refresh_token)
    if (data.id_token) sessionStorage.setItem(kId, data.id_token)
    sessionStorage.removeItem(kVerifier)
    sessionStorage.removeItem(kState)
    sessionStorage.removeItem(kNonce)
    return true
  }

  function getAccessToken(): string | null {
    return sessionStorage.getItem(kAccess)
  }

  function getRefreshToken(): string | null {
    return sessionStorage.getItem(kRefresh)
  }

  function getIdToken(): string | null {
    return sessionStorage.getItem(kId)
  }

  function getUser(): Record<string, any> | null {
    const idToken = getIdToken()
    return idToken ? decodeJwtPayload(idToken) : null
  }

  function getReturnPath(): string {
    return sanitizeReturnPath(sessionStorage.getItem(kReturn) || '/')
  }

  async function fetchUserinfo(): Promise<Record<string, any> | null> {
    const token = getAccessToken()
    if (!token) return null
    try {
      const json = await fetchWithTimeout(
        userinfoUrl,
        {
          headers: { Authorization: 'Bearer ' + token },
          credentials: 'include'
        },
        REQUEST_TIMEOUT_MS,
        (resp) => resp.json()
      )
      if (json && typeof json === 'object' && 'success' in json) {
        return json.data || null
      }
      return json || null
    } catch (e) {
      console.error('[sso-spa] 获取用户信息失败', e)
      return null
    }
  }

  async function refresh(): Promise<boolean> {
    const refreshToken = getRefreshToken()
    if (!refreshToken) return false
    const body = new URLSearchParams()
    body.set('grant_type', 'refresh_token')
    body.set('refresh_token', refreshToken)
    body.set('client_id', config.clientId)
    const data = await formPost(tokenUrl, body)
    if (!data) {
      // 传输层失败（网络错误 / 超时中断 / 非 JSON 响应 / 5xx）不能证明 RT 已失效：
      // 保留令牌并返回 false，由调用方重试
      return false
    }
    if (!data.access_token) {
      // 服务端明确返回无 access_token（如 invalid_grant，RT 过期/被吊销）：旧令牌已不可用，清空令牌让调用方重新登录
      sessionStorage.removeItem(kAccess)
      sessionStorage.removeItem(kRefresh)
      sessionStorage.removeItem(kId)
      return false
    }
    sessionStorage.setItem(kAccess, data.access_token)
    if (data.refresh_token) sessionStorage.setItem(kRefresh, data.refresh_token)
    if (data.id_token) sessionStorage.setItem(kId, data.id_token)
    return true
  }

  function clear(): void {
    sessionStorage.removeItem(kAccess)
    sessionStorage.removeItem(kRefresh)
    sessionStorage.removeItem(kId)
    sessionStorage.removeItem(kVerifier)
    sessionStorage.removeItem(kState)
    sessionStorage.removeItem(kNonce)
  }

  async function logout(options?: { mode?: 'local' | 'global' }): Promise<void> {
    const mode = options?.mode ?? 'global'
    const refreshToken = getRefreshToken()
    if (refreshToken) {
      const body = new URLSearchParams()
      body.set('token', refreshToken)
      body.set('token_type_hint', 'refresh_token')
      body.set('client_id', config.clientId)
      await formPost(revokeUrl, body)
    }
    const idToken = getIdToken()
    clear()
    if (mode === 'local') {
      return
    }
    const params = new URLSearchParams()
    params.set('client_id', config.clientId)
    if (idToken) params.set('id_token_hint', idToken)
    if (config.postLogoutRedirectUri) params.set('post_logout_redirect_uri', config.postLogoutRedirectUri)
    window.location.href = endSessionUrl + '?' + params.toString()
  }

  return {
    login,
    handleCallback,
    getAccessToken,
    getRefreshToken,
    getIdToken,
    getUser,
    fetchUserinfo,
    refresh,
    logout,
    clear,
    getReturnPath
  }
}
