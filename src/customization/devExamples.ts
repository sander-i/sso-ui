// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/** 仅开发期使用：把契约示例 JSON 原样喂给前端（生产构建会被 tree-shake）。 */
export type DevExample = 'v2' | 'fixed' | 'v1'

export async function loadDevExample(name: DevExample): Promise<unknown> {
  switch (name) {
    case 'v2':
      return JSON.parse(
        (await import('../../docs/examples/client-customization.v2.json?raw')).default,
      )
    case 'fixed':
      return JSON.parse(
        (await import('../../docs/examples/client-customization.v2.fixed.json?raw')).default,
      )
    case 'v1':
      return JSON.parse(
        (await import('../../docs/examples/client-customization.v1.legacy.json?raw')).default,
      )
  }
}
