// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

import httpRequest from '@/request/index';

/**
 * 第三方登录渠道展示信息（契约 C3：GET /sso/social/providers 响应元素）
 */
export interface SocialProviderInfo {
    provider: string;
    name: string;
    icon: string;
}

/**
 * 已启用渠道列表；未配置任何渠道时 data 为空数组
 */
export function getSocialProviders() {
    return httpRequest({
        url: '/sso/social/providers',
        method: 'get',
    });
}
