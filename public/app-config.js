// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/*
 * 运行时配置：部署后可直接修改本文件，无需重新构建前端。
 * 留空字符串的项会回落到构建期的 VITE_* 变量或代码默认值。
 * nginx 必须对本文件禁用缓存，否则改了不生效。
 */
window.__APP_CONFIG__ = {
  // SSO 接口基础路径（含代理前缀），默认取 VITE_API_SSO_BASE 或 /sso
  ssoBasePath: '',
  // AM 接口基础路径，默认取 VITE_API_AM_BASE 或 /am
  amBasePath: ''
}
