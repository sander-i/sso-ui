// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

import httpRequest from '@/request/index'

// 内部运营 Dashboard 接口（AM 侧 X-Internal-Token 保护，经 vite/nginx 同源代理转发）

export interface DashboardOverview {
  activeUsers: number
  newUsers: number
  loginCount: number
  loginFailCount: number
  onlineUsers: number
  onlinePeak: number
  avgSessionSeconds: number
}

export interface LoginTrendRow {
  date: string
  loginCount: number
  loginFailCount: number
  loginFailRate?: number
}

export interface UserGrowthRow {
  date: string
  newUsers: number
  activeUsers: number
}

export interface SessionDurationRow {
  date: string
  sessionCount: number
  avgSessionSeconds: number
  totalSessionSeconds: number
}

export interface SessionInterval {
  userId: number
  sessionId: string
  device?: string
  ip?: string
  start: string
  end: string
  status: 'active' | 'logout' | 'expired'
}

/** 响应拦截器已解包一层；这里再兼容 { data: R } 形态 */
const unwrap = <T>(res: unknown): T => {
  if (res && typeof res === 'object' && 'data' in (res as Record<string, unknown>)) {
    return (res as { data: T }).data
  }
  return res as T
}

export function getDashboardOverview(): Promise<DashboardOverview | null> {
  return httpRequest<DashboardOverview | null>({ url: '/am/api/v1/internal/dashboard/overview', method: 'get' }).then((res) => unwrap<DashboardOverview | null>(res))
}

export function getDashboardOnline(): Promise<AuthSessionRow[]> {
  return httpRequest<AuthSessionRow[]>({ url: '/am/api/v1/internal/dashboard/online', method: 'get' }).then((res) => unwrap<AuthSessionRow[]>(res))
}

export function getDashboardLoginTrend(params?: { from?: string; to?: string }): Promise<LoginTrendRow[]> {
  return httpRequest<LoginTrendRow[]>({ url: '/am/api/v1/internal/dashboard/login-trend', method: 'get', params }).then((res) => unwrap<LoginTrendRow[]>(res))
}

export function getDashboardUserGrowth(params?: { from?: string; to?: string }): Promise<UserGrowthRow[]> {
  return httpRequest<UserGrowthRow[]>({ url: '/am/api/v1/internal/dashboard/user-growth', method: 'get', params }).then((res) => unwrap<UserGrowthRow[]>(res))
}

export function getDashboardSessionDuration(params?: { from?: string; to?: string }): Promise<SessionDurationRow[]> {
  return httpRequest<SessionDurationRow[]>({ url: '/am/api/v1/internal/dashboard/session-duration', method: 'get', params }).then((res) => unwrap<SessionDurationRow[]>(res))
}

export function getDashboardSessionIntervals(params?: { date?: string }): Promise<SessionInterval[]> {
  return httpRequest<SessionInterval[]>({ url: '/am/api/v1/internal/dashboard/session-intervals', method: 'get', params }).then((res) => unwrap<SessionInterval[]>(res))
}

export interface AuthSessionRow {
  userId: number
  ip?: string
  device?: string
  loginTime?: string
}

export interface PlatformNavItem {
  id: number
  name: string
  code: string
  clientId?: string
  /** 平台自身 sso-client 登录入口，由后端按注册的回调地址推导 */
  entryUrl?: string
}

export function getDashboardNav(userId: number | string): Promise<PlatformNavItem[]> {
  return httpRequest<PlatformNavItem[]>({ url: '/am/api/v1/internal/dashboard/nav', method: 'get', params: { userId } }).then((res) => unwrap<PlatformNavItem[]>(res))
}
