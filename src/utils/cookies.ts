// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

import Cookies from 'js-cookie';

// 带类型校验的 Cookie 操作
export const cookieManager = {
    get: <T = string>(name: string): T | undefined => {
        const value = Cookies.get(name);
        try {
            return value ? JSON.parse(value) as T : undefined;
        } catch {
            return value as T;
        }
    },

    set: (name: string, value: any, options?: Cookies.CookieAttributes) => {
        const stringValue = typeof value === 'object'
            ? JSON.stringify(value)
            : value.toString();
        Cookies.set(name, stringValue, options);
    },

    remove: (name: string, options?: Cookies.CookieAttributes) => {
        Cookies.remove(name, options);
    }
};