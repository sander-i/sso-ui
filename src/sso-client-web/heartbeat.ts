// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

// sso-client-web 心跳检测（登录态保活 + 账号切换感知）
// 统一实现：以 BFF /me 为主校验（能感知本端会话失效与账号切换），低频拉取 SSO 定制化接口校正间隔
//   （customization.features.heartbeatIntervalSeconds，0 = 停止）；连续失败 3 次触发 onExpired；
//   页面隐藏暂停、可见恢复。间隔优先级：显式参数 > localStorage/cookie > 服务端 > 默认 5 秒。
import type { RBody } from './types'

export interface SsoHeartbeatFeatures {
  allowRegister?: boolean
  heartbeatIntervalSeconds?: number
  [key: string]: unknown
}

export interface SsoHeartbeatCustomization {
  style?: Record<string, unknown>
  features?: SsoHeartbeatFeatures
}

/** 账号切换信息：本次与上次心跳校验到的账号 */
export interface SsoAccountChangeInfo {
  /** 本次账号 */
  account: string
  /** 本次用户ID（字符串形式，可能为空） */
  userId: string
  /** 上次账号 */
  previousAccount: string
  /** 上次用户ID */
  previousUserId: string
}

export interface SsoHeartbeatOptions {
  /** 应用 client_id（定制化接口按 client_id 返回配置） */
  clientId: string
  /** BFF 登录态校验接口（GET，未登录返回 success=false）；为空则跳过主校验 */
  mePath?: string
  /** SSO 定制化接口路径（经接入方代理，如 /sso/oauth/customization） */
  customizationPath?: string
  /** 初始心跳间隔（秒）；缺省时读 localStorage/cookie，再缺省为 5 */
  intervalSeconds?: number
  /** 登录态失效（/me 未登录或连续 3 次失败）回调（已自动停止） */
  onExpired?: () => void
  /** 拉到定制化配置回调（可读取 allowRegister 等） */
  onConfigLoaded?: (cfg: SsoHeartbeatCustomization | null) => void
  /**
   * 账号切换回调：心跳校验到当前登录账号与上次记录不一致时触发。
   * 场景：同一浏览器在 SSO 切换了账号，其它接入平台无法立即感知，
   * 此时应视为「切换登录」并重新加载本端用户信息（具体动作由接入方决定）。
   */
  onAccountChanged?: (info: SsoAccountChangeInfo) => void
}

export interface SsoHeartbeat {
  start(): void
  stop(): void
  /** 以新间隔（秒）重启；<=0 等价 stop() */
  restart(seconds: number): void
  /** 销毁：停止并移除 visibilitychange 监听（组件卸载 / 测试清理时调用） */
  destroy(): void
  isRunning(): boolean
  getLastConfig(): SsoHeartbeatCustomization | null
  /** 当前生效的间隔（秒；未运行或已停止为 0） */
  getIntervalSeconds(): number
}

export const DEFAULT_HEARTBEAT_INTERVAL_SECONDS = 5
const MAX_FAILURE_COUNT = 3
const REQUEST_TIMEOUT_MS = 8000
const CONFIG_REFRESH_MS = 60000
const MIN_INTERVAL_SECONDS = 1
const STORAGE_KEY = 'ssoHeartbeatInterval'

class SessionExpiredError extends Error {}

function normalizeSeconds(value?: number): number {
  if (!value || value <= 0) return 0
  return Math.max(Math.floor(value), MIN_INTERVAL_SECONDS)
}

function readStoredInterval(): number | null {
  try {
    const ls = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null
    // 空字符串 Number('') 得到 0，会误关闭心跳，先排除空值
    if (ls !== null && ls.trim() !== '') {
      const n = Number(ls)
      if (Number.isFinite(n) && n >= 0) return n
    }
    if (typeof document !== 'undefined') {
      const prefix = STORAGE_KEY + '='
      const parts = document.cookie.split(';')
      for (const item of parts) {
        const part = item.trim()
        if (part.indexOf(prefix) === 0) {
          const raw = part.substring(prefix.length)
          if (raw.trim() === '') continue
          const n = Number(raw)
          if (Number.isFinite(n) && n >= 0) return n
        }
      }
    }
  } catch {
    // ignore
  }
  return null
}

export function createSsoHeartbeat(options: SsoHeartbeatOptions): SsoHeartbeat {
  const clientId = options.clientId || ''
  const mePath = options.mePath || ''
  const customizationPath = options.customizationPath || ''
  const onExpired = options.onExpired
  const onConfigLoaded = options.onConfigLoaded
  const onAccountChanged = options.onAccountChanged

  // 优先级：显式参数 > localStorage/cookie（0 表示关闭）> 默认 5 秒
  const storedInterval = readStoredInterval()
  let intervalSeconds: number
  if (options.intervalSeconds !== undefined) {
    intervalSeconds = normalizeSeconds(options.intervalSeconds)
  } else if (storedInterval !== null) {
    intervalSeconds = normalizeSeconds(storedInterval)
  } else {
    intervalSeconds = DEFAULT_HEARTBEAT_INTERVAL_SECONDS
  }
  let running = false
  let generation = 0
  let timer: ReturnType<typeof setTimeout> | null = null
  let inFlight: AbortController | null = null
  let failureCount = 0
  let lastConfig: SsoHeartbeatCustomization | null = null
  let lastConfigAt = 0
  /** 上次心跳校验到的账号（用于识别切换登录；首次校验只记录不回调） */
  let lastAccountKey: string | null = null
  let lastAccount = ''
  let lastUserId = ''

  function cancelTimer(): void {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  function abortInFlight(): void {
    if (inFlight) {
      try { inFlight.abort() } catch { /* ignore */ }
      inFlight = null
    }
  }

  function schedule(delayMs?: number): void {
    if (!running) return
    if (intervalSeconds <= 0) {
      stop()
      return
    }
    cancelTimer()
    // 页面隐藏时不排下一跳：可见时由 visibilitychange 立即补一次并重新排程，
    // 否则后台标签页会持续发请求
    if (typeof document !== 'undefined' && document.hidden) return
    const delay = delayMs !== undefined ? delayMs : intervalSeconds * 1000
    timer = setTimeout(function () {
      timer = null
      void beat(generation)
    }, delay)
  }

  async function refreshConfig(force: boolean): Promise<void> {
    if (!customizationPath || !clientId) return
    if (!force && Date.now() - lastConfigAt < CONFIG_REFRESH_MS) return
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    const timeoutId = controller ? setTimeout(function () { controller.abort() }, REQUEST_TIMEOUT_MS) : undefined
    try {
      const sep = customizationPath.indexOf('?') >= 0 ? '&' : '?'
      const res = await fetch(customizationPath + sep + 'client_id=' + encodeURIComponent(clientId), {
        method: 'GET',
        credentials: 'include',
        signal: controller ? controller.signal : undefined
      })
      const body = (await res.json().catch(function () { return null })) as RBody<SsoHeartbeatCustomization> | null
      if (!res.ok || !body || body.success === false || !body.data) return
      lastConfig = body.data
      onConfigLoaded?.(lastConfig)
      const server = lastConfig.features ? lastConfig.features.heartbeatIntervalSeconds : undefined
      if (typeof server === 'number') {
        const next = normalizeSeconds(server)
        if (next <= 0) {
          intervalSeconds = 0
          stop()
          return
        }
        intervalSeconds = next
      }
    } catch {
      // 定制化失败静默：沿用当前间隔（超时由 AbortController 兜底，不会拖住下一次心跳）
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId)
      // 无论成功失败都记录本次尝试时间，避免定制化接口持续失败时每次心跳都重复拉取
      lastConfigAt = Date.now()
    }
  }

  /** 从 /me 响应中解析账号标识（account 为稳定登录账号；name 仅是展示名，修改昵称不应触发账号切换） */
  function parseIdentity(data: unknown): { account: string; userId: string } {
    const source = (data && typeof data === 'object') ? data as Record<string, unknown> : {}
    const account = typeof source.account === 'string' ? source.account : ''
    const userId = source.userId === undefined || source.userId === null ? '' : String(source.userId)
    return { account, userId }
  }

  /**
   * 记住本次账号并与上次比较：不一致即视为切换登录，回调接入方重新加载用户信息。
   * 首次校验只记录不回调，避免登录初始化被误判为切换。
   */
  function trackAccount(data: unknown): void {
    const identity = parseIdentity(data)
    const key = identity.account || identity.userId
    if (!key) return
    if (lastAccountKey && lastAccountKey !== key) {
      console.warn('[sso-heartbeat] 检测到登录账号切换：' + lastAccountKey + ' -> ' + key)
      // 接入方回调异常不应计入心跳失败（否则会连续 3 次后误判断线），仅告警
      try {
        onAccountChanged?.({
          account: identity.account,
          userId: identity.userId,
          previousAccount: lastAccount,
          previousUserId: lastUserId
        })
      } catch (e) {
        console.warn('[sso-heartbeat] onAccountChanged 回调异常：', e)
      }
    }
    lastAccountKey = key
    lastAccount = identity.account
    lastUserId = identity.userId
  }

  async function beat(gen: number): Promise<void> {
    if (!running || gen !== generation) return
    if (mePath) {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
      inFlight = controller
      const timeoutId = controller ? setTimeout(function () { controller.abort() }, REQUEST_TIMEOUT_MS) : undefined
      try {
        const resp = await fetch(mePath, {
          method: 'GET',
          credentials: 'include',
          headers: { Accept: 'application/json' },
          signal: controller ? controller.signal : undefined
        })
        if (gen !== generation || !running) return
        // 只有 401/403 能确定会话失效；5xx/502 等网关抖动按普通失败计数，
        // 否则一次瞬时故障就会把仍有效的登录态踢下线
        if (resp.status === 401 || resp.status === 403) {
          throw new SessionExpiredError('HTTP ' + resp.status)
        }
        if (!resp.ok) throw new Error('HTTP ' + resp.status)
        const body = (await resp.json().catch(function () { return null })) as RBody<unknown> | null
        // 200 但响应体非 JSON/为空（如滚动发布期间的网关错误页）无法判定会话状态，
        // 按普通失败计数；只有成功解析且明确未登录才算会话失效
        if (!body) throw new Error('响应体无法解析')
        if (body.success !== true || body.data === undefined || body.data === null) {
          throw new SessionExpiredError(body.message ? body.message : '未登录')
        }
        // 记录本次账号：与上次不一致说明已在 SSO 切换登录，通知接入方重新加载用户信息
        trackAccount(body.data)
        failureCount = 0
      } catch (e) {
        if (gen !== generation || !running) return
        if (e instanceof SessionExpiredError) {
          console.warn('[sso-heartbeat] 登录态已失效：', e.message)
          stop()
          onExpired?.()
          return
        }
        failureCount += 1
        console.warn('[sso-heartbeat] 校验失败（' + failureCount + '/' + MAX_FAILURE_COUNT + '）', e)
        if (failureCount >= MAX_FAILURE_COUNT) {
          console.warn('[sso-heartbeat] 连续失败，判定登录态失效，停止心跳')
          stop()
          onExpired?.()
          return
        }
        schedule()
        return
      } finally {
        if (timeoutId !== undefined) clearTimeout(timeoutId)
        if (inFlight === controller) inFlight = null
      }
    }
    await refreshConfig(false)
    if (gen !== generation || !running) return
    schedule()
  }

  function start(): void {
    if (running) return
    // 主校验（/me）可用即可启动；仅当没有 /me 时才要求定制化配置完整（clientId + customizationPath）
    if (!mePath && (!customizationPath || !clientId)) {
      console.warn('[sso-heartbeat] 未配置 mePath，且定制化接口缺少 clientId 或 customizationPath，心跳未启动')
      return
    }
    if (intervalSeconds <= 0) {
      console.info('[sso-heartbeat] 心跳间隔为 0，心跳未启动')
      return
    }
    running = true
    failureCount = 0
    const gen = ++generation
    void (async function () {
      await refreshConfig(true)
      if (!running || gen !== generation) return
      void beat(gen)
    })()
  }

  function stop(): void {
    running = false
    generation += 1
    cancelTimer()
    abortInFlight()
  }

  function restart(seconds: number): void {
    const next = normalizeSeconds(seconds)
    stop()
    if (next <= 0) {
      intervalSeconds = 0
      return
    }
    intervalSeconds = next
    start()
  }

  function handleVisibility(): void {
    if (!running) return
    if (typeof document === 'undefined') return
    if (document.hidden) {
      cancelTimer()
    } else {
      // 可见时补一次校验；若已有在飞请求则不重复发（避免双心跳）
      if (!inFlight) void beat(generation)
    }
  }

  function destroy(): void {
    stop()
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility)
  }

  return {
    start,
    stop,
    restart,
    destroy,
    isRunning: function () { return running },
    getLastConfig: function () { return lastConfig },
    getIntervalSeconds: function () { return running ? intervalSeconds : 0 }
  }
}

/** 便捷用法：创建并立即启动心跳；需要手动 stop/restart 时改用 createSsoHeartbeat */
export function startSsoHeartbeat(options: SsoHeartbeatOptions): SsoHeartbeat {
  const heartbeat = createSsoHeartbeat(options)
  heartbeat.start()
  return heartbeat
}
