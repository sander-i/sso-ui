// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * skywalking-client-js 1.1.0 的 package.json 里 `types` 指向 `lib/src/index.ts`，但发布包只带了
 * `lib/src/types.ts`，没有 index 声明文件，TS 解析不到类型。这里按 `ClientMonitor.register()` 的
 * 实际入参补一份最小声明（只覆盖 sso-ui 用到的部分）。
 */
declare module 'skywalking-client-js' {
  interface ClientMonitorRegisterConfig {
    collector?: string
    service?: string
    serviceVersion?: string
    pagePath?: string
    jsErrors?: boolean
    apiErrors?: boolean
    resourceErrors?: boolean
    detailMode?: boolean
    enableSPA?: boolean
  }

  const ClientMonitor: {
    register(config: ClientMonitorRegisterConfig): void
  }

  export default ClientMonitor
}
