// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

import httpRequest from '@/request/index';

/**
 * 验证是否登录
 */
export function getVerify() {
    return httpRequest({
        url: '/sso/kisso/token/verify',
        method: 'get',
    });
}

/**
 * 解析token是否正常
 * @param param ssoToken
 */
export function getAnalysis(param: string) {
    return httpRequest({
        url: '/sso/kisso/token/analysis',
        method: 'get',
        params: {
            'ssoToken': param
        }
    });
}

/**
 * Form登录（账号密码通过 RequestBody 传入，避免明文暴露于 URL / 日志 / Referer）
 * @param account 帐号
 * @param password 密码
 * @param remember 记住我（契约 C2：true 时后端延长 cookie 有效期）
 */
export function postLogin(account: string, password: string, remember = false) {
    return httpRequest({
        url: '/sso/kisso/token/login',
        method: 'post',
        data: {
            account,
            password,
            remember
        },
    });
}

/**
 * 注册（契约 C1：POST /sso/register；用户名密码通过 RequestBody 传入）
 * @param username 用户名（4-20 字符）
 * @param password 密码（8-20 位字母数字）
 * @param mobile 手机号（与 email 二选一）
 * @param email 邮箱（与 mobile 二选一）
 */
export function postRegister(username: string, password: string, mobile = '', email = '') {
    return httpRequest({
        url: '/sso/register',
        method: 'post',
        data: {
            username,
            password,
            mobile,
            email
        },
    });
}

/**
 * 重置密码（弱校验：手机号/邮箱任一匹配）
 * @param username 用户名
 * @param mobile 手机号（与 email 二选一）
 * @param email 邮箱（与 mobile 二选一）
 * @param newPassword 新密码（8-20 位字母数字）
 */
export function postResetPassword(username: string, mobile: string, email: string, newPassword: string) {
    return httpRequest({
        url: '/sso/reset-password',
        method: 'post',
        data: {
            username,
            mobile,
            email,
            newPassword
        },
    });
}

/**
 * 读取登录页定制化配置（免登录接口；返回 { web, android, features } 三段）
 * @param clientId 应用ID
 */
export function getCustomization(clientId: string) {
    return httpRequest({
        url: '/sso/oauth/customization',
        method: 'get',
        params: {
            'client_id': clientId
        },
    });
}

/**
 * 刷新token
 */
export function putRenewal() {
    return httpRequest({
        url: '/sso/kisso/token/renewal',
        method: 'put',
    });
}

/**
 * 退出登录（仅清理当前会话的 SSO 令牌，不通知已接入应用）
 */
export function deleteLogout() {
    return httpRequest({
        url: '/sso/kisso/token/logout',
        method: 'delete',
    });
}

/**
 * 全局退出登录
 * 调用 SSO 统一登出端点（/oauth/logout）：清理当前用户全部 SSO 令牌与会话，
 * 并以签名回调通知所有已接入应用同步清理本地会话。
 */
export function postGlobalLogout() {
    return httpRequest({
        url: '/sso/oauth/logout',
        method: 'post',
    });
}
