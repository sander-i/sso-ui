// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

import { computed, ref } from 'vue'
import { getCustomization } from '@/request/apis/kisso/html5'
import { setCustomization } from '@/themes/themeStore'
import { normalizeClientCustomization } from './normalize'
import type { Base, ClientCustomization, ThemeCapabilities } from './types'

const CACHE_PREFIX = 'sso-client-custom:'
const CACHE_TTL = 24 * 60 * 60 * 1000

/** 开发期 mock：用 docs/examples/*.json 原样驱动页面（计划 §10.12） */
const DEV_EXAMPLES: Record<string, 'v2' | 'fixed' | 'v1'> = {
  'demo-retail': 'v2',
  'demo-finance': 'fixed',
  'demo-legacy': 'v1',
}

interface CacheEntry {
  version?: unknown
  at?: unknown
  etag?: unknown
  data: unknown
}

function isFresh(entry: CacheEntry, now = Date.now()): boolean {
  const at = typeof entry.at === 'number' ? entry.at : NaN
  if (!Number.isFinite(at)) return false
  const age = now - at
  return age >= 0 && age < CACHE_TTL
}

function readCache(clientId: string): CacheEntry | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + clientId)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CacheEntry>
    return parsed && typeof parsed === 'object' && 'data' in parsed
      ? (parsed as CacheEntry)
      : null
  } catch {
    return null
  }
}

function writeCache(clientId: string, data: unknown, etag?: string): void {
  try {
    const entry: CacheEntry = { version: 2, at: Date.now(), etag: etag ?? null, data }
    localStorage.setItem(CACHE_PREFIX + clientId, JSON.stringify(entry))
  } catch {
    /* 隐私模式 / 存储满：忽略 */
  }
}

/**
 * 定制化主题接入：getCustomization → normalize(v1→v2) → themeStore。
 * 先读 24h 缓存再请求；接口失败保留 last-good，绝不阻塞登录。
 */
export function useClientTheme(initial: ClientCustomization | null = null) {
  const customization = ref<ClientCustomization | null>(initial)
  if (initial) setCustomization(initial)

  let loadedId = ''
  let requestToken = 0

  const capabilities = computed<ThemeCapabilities>(() => {
    const theme = customization.value?.theme
    const policy = theme?.policy ?? 'inherit'
    const allowed: Base[] =
      policy === 'fixed'
        ? [theme?.fixed?.base ?? 'light']
        : theme?.allowed?.length
          ? Array.from(new Set(theme.allowed))
          : ['light', 'dark']
    return {
      policy,
      allowed,
      canPickTheme: policy !== 'fixed',
      canToggleBase: policy !== 'fixed' && allowed.includes('light') && allowed.includes('dark'),
      canAuto: policy !== 'fixed' && theme?.autoSwitch?.enabled !== false,
      holidayAllowed: policy !== 'fixed' && theme?.allowHoliday !== false,
    }
  })

  function applyCustomization(next: ClientCustomization | null): void {
    customization.value = next
    setCustomization(next)
  }

  function applyNormalized(
    raw: unknown,
    clientId: string,
    onData?: (data: ClientCustomization) => void,
  ): ClientCustomization | null {
    const normalized = normalizeClientCustomization(raw, clientId)
    if (!normalized) return null
    applyCustomization(normalized)
    onData?.(normalized)
    return normalized
  }

  async function loadAsync(
    id: string,
    seq: number,
    onData?: (data: ClientCustomization) => void,
  ): Promise<void> {
    if (import.meta.env.DEV && DEV_EXAMPLES[id]) {
      try {
        const { loadDevExample } = await import('./devExamples')
        const raw = await loadDevExample(DEV_EXAMPLES[id])
        if (seq !== requestToken) return
        if (applyNormalized(raw, id, onData)) writeCache(id, raw)
      } catch (error) {
        if (import.meta.env.DEV) {
          console.warn('[customization] dev example failed', error)
        }
      }
      return
    }

    // 先读缓存：TTL 内的缓存立即上屏（避免首帧闪默认皮肤），过期则丢弃
    const cached = readCache(id)
    if (cached && isFresh(cached)) applyNormalized(cached.data, id, onData)

    try {
      const res = await getCustomization(id)
      if (seq !== requestToken) return
      const raw = (res as { data?: unknown } | null)?.data ?? res
      const normalized = applyNormalized(raw, id, onData)
      if (normalized) writeCache(id, raw)
    } catch {
      // 4xx/5xx：保留 TTL 内的缓存或默认样式，不阻塞登录
    }
  }

  /**
   * 绑定 client_id 并加载定制化；同一实例重复调用同 ID 只加载一次。
   * onData 用于 useLoginSkin 等展示层同步（归一化后的 v2 结构）。
   */
  function load(clientId: string, onData?: (data: ClientCustomization) => void): void {
    const id = clientId.trim()
    if (!id || loadedId === id) return
    loadedId = id
    const seq = ++requestToken
    void loadAsync(id, seq, onData)
  }

  function clearCustomization(): void {
    loadedId = ''
    requestToken += 1
    applyCustomization(null)
  }

  return { customization, capabilities, load, applyCustomization, clearCustomization }
}
