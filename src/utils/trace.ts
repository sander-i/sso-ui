// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

import ClientMonitor from 'skywalking-client-js'

/**
 * 浏览器侧链路追踪。
 *
 * <p>两件事：</p>
 * <ol>
 *   <li>初始化 SkyWalking 浏览器探针，让 XHR/fetch 自动带上 {@code sw8} 头，
 *       浏览器与后端共用同一条 SkyWalking 链路；</li>
 *   <li>每个出站请求带一个 {@code X-Trace-Id}，并记录后端响应回来的值供 console 日志使用，
 *       用于 agent 未挂载时（本地开发）也能按 ID 把前后端日志串起来。</li>
 * </ol>
 *
 * <p><b>为什么每请求一个新 ID：</b>后端在拿不到 agent traceId 时会沿用请求头里的值。
 * 如果整页共用一个 ID，该页所有请求会塌缩成同一条链路，按 traceId 查日志会查到一堆不相干的行。</p>
 *
 * <p><b>collector：</b>{@code skywalking-client-js} 会在 collector 后面拼 {@code /browser/perfData}
 * 与 {@code /v3/segments}。OAP 的 REST 端口通常只监听内网回环，需要由网关把这两个路径反代过去。
 * 未配置 {@code VITE_SW_COLLECTOR} 时整体跳过初始化，本地开发不产生 404 噪音。</p>
 *
 * @author sander
 */

/** 最近一次响应回来的链路 ID，只用于 console 日志 */
let lastTraceId = ''

function newTraceId(): string {
  const c = globalThis.crypto as Crypto | undefined
  if (c && typeof c.randomUUID === 'function') {
    return c.randomUUID().replace(/-/g, '')
  }
  return Math.random().toString(16).slice(2) + Date.now().toString(16)
}

/** 出站请求用：每个请求一个新 ID */
export function nextTraceId(): string {
  return newTraceId()
}

/** console 日志用：最近一次链路的 ID，还没有响应时临时生成一个 */
export function getTraceId(): string {
  return lastTraceId || newTraceId()
}

/** 后端在响应头里回了 X-Trace-Id（就是 SkyWalking traceId），记为本次链路 ID 供日志使用 */
export function adoptResponseTraceId(headers: Record<string, unknown> | undefined): void {
  const raw = headers?.['x-trace-id']
  const id = Array.isArray(raw) ? raw[0] : raw
  if (typeof id === 'string' && /^[A-Za-z0-9.-]{8,64}$/.test(id)) {
    lastTraceId = id
  }
}

/** 初始化浏览器探针；未显式启用时整体跳过，本地开发不受影响 */
export function initSkyWalking(): void {
  if (import.meta.env.VITE_SW_ENABLED !== 'true') {
    return
  }
  // 默认同源：网关已把 /browser/* 与 /v3/segment(s) 反代到 OAP REST，
  // 因此不需要为每个环境单独配地址；确有独立采集域名时再用 VITE_SW_COLLECTOR 覆盖
  const collector = (import.meta.env.VITE_SW_COLLECTOR as string | undefined) || window.location.origin
  ClientMonitor.register({
    collector,
    service: (import.meta.env.VITE_SW_SERVICE as string) || 'sso-ui',
    serviceVersion: (import.meta.env.VITE_SW_VERSION as string) || '1.0.0',
    pagePath: window.location.pathname,
    jsErrors: true,
    apiErrors: true,
    resourceErrors: true,
    detailMode: true,
    enableSPA: true
  })
}
