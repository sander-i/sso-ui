// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * 登录失败提示统一处理：
 * - 「账号/密码」类错误统一收敛为友好文案「账号或密码有误！」；
 * - 其它错误（服务不可用、账号未关联用户档案等）直接展示服务端返回信息。
 */

/** 判定是否为账号/密码类错误 */
export function isCredentialError(message?: string): boolean {
  const msg = (message || '').trim()
  if (!msg) return false
  return (
    /(帐号|账号|用户名)[^，。,.!！]{0,10}密码/.test(msg) ||
    /密码(错误|有误|不正确|无效|不能为空)/.test(msg) ||
    /(鉴权|认证|身份验证)失败/.test(msg) ||
    /bad credentials|invalid (username|password)|incorrect (username|password)/i.test(msg)
  )
}

/** 判定是否为网络/超时类技术错误 */
export function isTransportError(message?: string): boolean {
  const msg = (message || '').trim()
  if (!msg) return false
  return (
    /^network error$/i.test(msg) ||
    /timeout of \d+ms exceeded/i.test(msg) ||
    /^failed to fetch$/i.test(msg) ||
    /^request (failed|aborted)$/i.test(msg) ||
    /^request failed with status code \d+$/i.test(msg) ||
    /ECONN(ABORTED|REFUSED|RESET)/i.test(msg)
  )
}

/** 登录失败提示文案：账号/密码错误固定文案，网络异常转友好文案，其它直接透传 */
export function loginErrorMessage(message?: string): string {
  const msg = (message || '').trim()
  if (!msg) return '登录失败，请稍后重试'
  if (isCredentialError(msg)) return '账号或密码有误！'
  if (isTransportError(msg)) return '网络异常或服务不可用，请稍后重试'
  return msg
}

/** 从 axios 异常中提取服务端返回的错误信息 */
export function extractErrorMessage(err: any): string {
  const data = err && err.response && err.response.data
  if (data) {
    if (typeof data === 'string') return data
    const message = data.message || data.msg
    if (message) return String(message)
  }
  return (err && err.message) || ''
}
