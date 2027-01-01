// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * 定制化归一化：M3 起由 `@keystone/runtime-core` 提供。
 *
 * 行为与旧实现逐行一致，唯一差别是告警回调由注入提供（旧实现读 `import.meta.env.DEV`）。
 * 本文件保持既有函数签名与导入路径不变。
 */
import {
  normalizeClientCustomization as normalizeCore,
} from '@keystone/runtime-core'
import type { ClientCustomization, NormalizeOptions } from '@keystone/runtime-core'

const options: NormalizeOptions = {
  warn: import.meta.env.DEV ? console.warn : undefined,
}

export { safeBackground, safeImageUrl } from '@keystone/runtime-core'

/** v1 → v2 归一化 + 枚举/时区/日期/令牌白名单校验；失败返回 null */
export function normalizeClientCustomization(
  raw: unknown,
  clientId?: string,
): ClientCustomization | null {
  return normalizeCore(raw, clientId, options)
}
