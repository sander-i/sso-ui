// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * 定制化契约：M3 起由 `@keystone/runtime-core` 提供。
 *
 * 本文件只做类型再导出，保持既有 `@/customization/types` 导入路径不变。
 * 注意：令牌变量名表已中性化为 `SHARED_TOKEN_VARS`（只含 `--ds-*`），
 * sso-ui 私有的 `--sso-*` 映射在 `@/themes/resolve` 里注入。
 */
export type * from '@keystone/runtime-core'
