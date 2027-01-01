// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

// sso-client-web 公共类型（SsoUser 以 sso.ts 为单一来源）
import type { Ref } from 'vue'
import type { SsoUser } from './sso'

export type { SsoUser } from './sso'

/** 后端统一响应体（R<T>）的宽松形态 */
export interface RBody<T> {
  success?: boolean
  data?: T
  message?: string
}

/** 可注入的请求器：axios 实例（含 get/post）或自定义实现 */
export interface SsoRequestLike {
  get(url: string, config?: any): Promise<any>
  post(url: string, data?: any, config?: any): Promise<any>
}

export interface SsoAuthConfig<TProfile = SsoUser> {
  /** 登录入口路径：浏览器跳转 {origin}{loginPath}?redirect=xx（SDK 端点，302 到 SSO 授权端点） */
  loginPath?: string
  /** 本地登出接口路径（POST，仅清当前端会话） */
  logoutPath?: string
  /** 全局登出接口路径（POST，返回 { ssoLogoutUrl } 指向 SSO end_session）；缺省为 logoutPath + '/global' */
  logoutGlobalPath?: string
  /** 当前用户接口路径（GET，返回 { userId, account, name, profile }） */
  mePath?: string
  /** 本地存储键前缀：{prefix}Token / {prefix}Permissions / {prefix}UserProfile / {prefix}SessionVerified */
  storagePrefix?: string
  /** 自定义请求器；默认 fetch（credentials: include）。接入方建议注入项目 axios 实例，复用拦截器语义 */
  request?: SsoRequestLike
  /** /me 原始数据 -> 业务资料对象 适配回调（默认直通） */
  onProfile?: (raw: SsoUser) => TProfile
  /** logout 未取到 ssoLogoutUrl 时的兜底跳转路径（默认 '/'） */
  fallbackPath?: string
}

export interface SsoAuth<TProfile = SsoUser> {
  /** 业务资料响应式引用（vue ref），UI 直接订阅即可 */
  userProfileRef: Ref<TProfile | null>
  getToken(): string | null
  setToken(value: string | null): void
  getPermissions(): string[]
  setPermissions(value: any): void
  getUserProfile(): TProfile | null
  setUserProfile(value: TProfile | null): void
  getSessionVerified(): boolean
  setSessionVerified(verified: boolean): void
  /** 清空本地会话（token/权限/资料/会话验证标记） */
  clearSession(): void
  /** 跳转 SDK 登录入口（登录后回跳 redirectPath，默认 '/'） */
  redirectToSso(redirectPath?: string): void
  /** 请求 /me 原始响应（未登录/异常返回 null） */
  fetchMe(): Promise<RBody<SsoUser> | null>
  /** 请求 /me 并写入本地会话；成功返回 true */
  verifyLogin(): Promise<boolean>
  /** 重新拉取 /me 并刷新本地会话（已登录态刷新用） */
  refreshMe(): Promise<TProfile | null>
  /** 退出：mode=global（默认）清 SDK 会话并跳 SSO end_session；mode=local 仅清当前端 */
  logout(options?: { mode?: 'local' | 'global'; fallback?: () => void }): Promise<void>
  /** 认证失效处理（清会话 + 防抖跳转）；返回是否由本次调用触发跳转 */
  handleAuthFailure(): boolean
  /** 静默重登：借 SSO 会话经 fetch 跟随完整授权链重建本端会话（无 document 导航）；成功返回 true，失败返回 false（调用方回退跳转链） */
  silentLogin(): Promise<boolean>
}
