// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

// sso-client-web 汇总导出
// 来源版本：sso-client-web v1.5.0（2026-10-15，心跳统一为 BFF /me 主校验 + 定制化间隔自适应 + 账号切换感知）
export const SSO_WEB_VERSION = '1.5.0'

export { createSsoWeb } from './sso'
export type { SsoWebOptions } from './sso'
export { createSsoAuth } from './auth'
export { createSsoSpaAuth } from './auth-spa'
export { createSsoGuard } from './guard'
export { installAxiosAuth } from './http'
export { createSsoLogin } from './login'
export { createSsoHeartbeat, startSsoHeartbeat } from './heartbeat'

export type { SsoUser } from './sso'
export type { RBody, SsoRequestLike, SsoAuthConfig, SsoAuth } from './types'
export type { SsoSpaConfig, SsoSpaAuth } from './auth-spa'
export type { SsoRouteLike, SsoGuardOptions } from './guard'
export type { SsoAxiosLike, InstallAxiosAuthOptions } from './http'
export type { SsoLoginOptions, SsoLoginHandle } from './login'
export type { SsoHeartbeat, SsoHeartbeatOptions, SsoHeartbeatCustomization, SsoHeartbeatFeatures, SsoAccountChangeInfo } from './heartbeat'
