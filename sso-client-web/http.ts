// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

// sso-client-web axios 挂载：401 静默重登优先（无跳转），失败回退清会话 + 防抖跳转 SSO 登录
import type { SsoAuth } from './types'

/** 最小的 axios 实例形态（避免对 axios 类型的硬依赖） */
export interface SsoAxiosLike {
  interceptors: {
    response: {
      use(onFulfilled?: (value: any) => any, onRejected?: (error: any) => any): any
    }
  }
  /** 可选：axios 实例本身为可调用函数，用于重放请求（axios 实例同时是函数） */
  request?(config: any): Promise<any>
}

export interface InstallAxiosAuthOptions {
  /** 返回 true 时跳过该请求的 401 处理（白名单接口、静默请求等） */
  skip?: (config: any) => boolean
  /** 静默重登失败且防抖期内未触发跳转时的回调（可用于提示"登录已过期"） */
  onAuthFailure?: (error: any) => void
}

export function installAxiosAuth(instance: SsoAxiosLike, ssoAuth: SsoAuth, options: InstallAxiosAuthOptions = {}): void {
  instance.interceptors.response.use(undefined, async (error: any) => {
    const config = error?.config
    if (error?.response?.status !== 401 || options.skip?.(config)) {
      return Promise.reject(error)
    }
    // 首次 401：先静默重登（fetch 链重建会话，无 document 导航），成功则重放原请求
    if (config && !config.__ssoRetried) {
      const restored = await ssoAuth.silentLogin()
      if (restored) {
        if (typeof instance.request === 'function') {
          return instance.request({ ...config, __ssoRetried: true })
        }
        // 会话已重建但实例不可重放：保留新会话，只把错误交给调用方重试
        return Promise.reject(error)
      }
    }
    // 静默失败或重放后仍失败：回退原跳转链（清会话 + 防抖跳转）
    const redirected = ssoAuth.handleAuthFailure()
    if (!redirected) {
      options.onAuthFailure?.(error)
    }
    return Promise.reject(error)
  })
}
