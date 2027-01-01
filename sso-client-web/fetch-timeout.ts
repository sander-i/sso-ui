// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

// 共享请求超时封装：AbortController + setTimeout，供 auth.ts / auth-spa.ts 复用
// AbortController 不可用时退化为无 signal 请求（与旧实现一致）
// read 可选：超时窗口覆盖响应体读取（fetch 拿到响应头即 resolve，body 挂死仍需兜底）
export async function fetchWithTimeout<T = Response>(
  url: string,
  init: RequestInit,
  ms: number,
  read?: (resp: Response) => Promise<T>
): Promise<T> {
  const consume: (resp: Response) => Promise<T> = read ?? ((resp) => Promise.resolve(resp as unknown as T))
  if (typeof AbortController === 'undefined') {
    return consume(await fetch(url, init))
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  try {
    return await consume(await fetch(url, { ...init, signal: controller.signal }))
  } finally {
    clearTimeout(timer)
  }
}
