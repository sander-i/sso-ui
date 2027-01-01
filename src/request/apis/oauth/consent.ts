// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

import httpRequest from '@/request/index';

/**
 * 平台授权确认 API（走 /sso 代理前缀）
 */
export interface R<T = any> {
  success: boolean;
  code?: string;
  msg?: string;
  message?: string;
  data: T;
}

/** 授权决策：allow=同意授权，deny=拒绝授权 */
export function decision(clientId: string, decision: 'allow' | 'deny'): Promise<R<string>> {
  // 后端 OAuthConsentController#decision 使用 @RequestParam，必须走 query。
  // 安全改善需后端改为 @RequestBody 后再同步改这里（否则 client_id/decision 会进访问日志）。
  return httpRequest({
    url: '/sso/oauth/consent/decision',
    method: 'post',
    params: { client_id: clientId, decision },
  });
}
