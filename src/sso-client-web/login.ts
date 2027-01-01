// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

// sso-client-web 站内登录弹窗：XHR 直登 SSO（无页面跳转），成功后静默重建本端会话
import type { SsoAuth } from './types'

export interface SsoLoginOptions {
  /** 登录接口地址：SSO 端 POST {endpoint}（如 https://host:8443/kisso/token/login） */
  endpoint: string
  /** 登录成功（且尝试静默重建会话）后的回调，默认行为由调用方决定（通常跳转目标页） */
  onSuccess?: () => void
  /** 传入 auth 实例：登录成功后自动 silentLogin() 在 JS 层重建本端会话（无 document 导航） */
  auth?: SsoAuth
  /** 弹窗标题（默认「统一登录」） */
  title?: string
}

export interface SsoLoginHandle {
  /** 打开弹窗（重复调用无副作用） */
  open(): void
  /** 关闭弹窗（保留节点，可再次 open） */
  close(): void
  /** 销毁（移除节点与事件监听） */
  destroy(): void
}

const STYLE_ID = 'ssologin-style'
const LOGIN_TIMEOUT_MS = 10000

const CSS = `
/* 站内登录弹窗：挂在 <body> 上，不在任何 .ds-root 内，因此直接读 :root 上的 --ds-* 变量。
 * 令牌在暗色主题下会整体翻转；此前这里全部写死浅色，暗色站点会弹出刺眼白框。 */
.ssologin-overlay{position:fixed;inset:0;background:var(--ds-color-overlay,rgba(0,0,0,.45));display:flex;align-items:center;justify-content:center;z-index:99999;}
.ssologin-card{width:360px;max-width:92vw;background:var(--ds-color-surface,#fff);border:1px solid var(--ds-color-border,transparent);border-radius:var(--ds-radius-md,10px);box-shadow:var(--ds-shadow-md,0 12px 40px rgba(0,0,0,.2));padding:24px;font-size:14px;color:var(--ds-color-text,#333);box-sizing:border-box;}
.ssologin-title{margin:0 0 16px;font-size:18px;font-weight:600;text-align:center;color:var(--ds-color-text,#333);}
.ssologin-field{display:block;width:100%;box-sizing:border-box;height:38px;line-height:38px;padding:0 10px;margin-bottom:12px;border:1px solid var(--ds-color-border,#dcdfe6);border-radius:var(--ds-radius-sm,6px);outline:none;font-size:14px;background:var(--ds-color-surface,#fff);color:var(--ds-color-text,#333);}
.ssologin-field::placeholder{color:var(--ds-color-text-subtle,#a8abb2);}
.ssologin-field:focus{border-color:var(--ds-color-accent,#409eff);box-shadow:0 0 0 1px var(--ds-color-accent,#409eff);}
.ssologin-error{color:var(--ds-color-danger,#f56c6c);font-size:12px;min-height:18px;margin:0 0 8px;word-break:break-all;}
.ssologin-btn{display:block;width:100%;height:38px;border:none;border-radius:var(--ds-radius-sm,6px);background:var(--ds-color-accent,#409eff);color:var(--ds-color-text-inverse,#fff);font-size:15px;cursor:pointer;margin:0 0 10px;}
.ssologin-btn:hover{background:var(--ds-color-accent-hover,#66b1ff);}
.ssologin-btn:disabled{opacity:.6;cursor:not-allowed;}
.ssologin-btn-link{background:none;color:var(--ds-color-accent,#409eff);border:none;width:100%;cursor:pointer;font-size:13px;padding:0;}
`

let styleInjected = false
function ensureStyle(): void {
  if (styleInjected || (typeof document !== 'undefined' && document.getElementById(STYLE_ID))) {
    styleInjected = true
    return
  }
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = CSS
  document.head.appendChild(style)
  styleInjected = true
}

/** 解析 R 体响应（兼容 {success} 与 axios 包装 {data:{success}}） */
function parseBody(res: any): { success: boolean; message: string } {
  if (!res || typeof res !== 'object') return { success: false, message: '' }
  const body = 'success' in res ? res : res.data
  if (body && typeof body === 'object' && 'success' in body) {
    return { success: !!body.success, message: body.message || body.msg || '' }
  }
  return { success: false, message: res.message || res.msg || '' }
}

export function createSsoLogin(options: SsoLoginOptions): SsoLoginHandle {
  const overlay = document.createElement('div')
  overlay.className = 'ssologin-overlay'
  overlay.style.display = 'none'

  const card = document.createElement('div')
  card.className = 'ssologin-card'
  card.innerHTML = [
    '<h3 class="ssologin-title"></h3>',
    '<form novalidate>',
    '  <input class="ssologin-field" type="text" autocomplete="username" placeholder="账号" />',
    '  <input class="ssologin-field" type="password" autocomplete="current-password" placeholder="密码" />',
    '  <p class="ssologin-error"></p>',
    '  <button class="ssologin-btn" type="submit">登 录</button>',
    '</form>',
    '<button class="ssologin-btn-link" type="button">前往统一登录（新页面）</button>'
  ].join('')
  ;(card.querySelector('.ssologin-title') as HTMLElement).textContent = options.title || '统一登录'

  const form = card.querySelector('form') as HTMLFormElement
  const accountInput = card.querySelector('input[type="text"]') as HTMLInputElement
  const passwordInput = card.querySelector('input[type="password"]') as HTMLInputElement
  const errorEl = card.querySelector('.ssologin-error') as HTMLParagraphElement
  const submitBtn = card.querySelector('.ssologin-btn') as HTMLButtonElement
  const fallbackBtn = card.querySelector('.ssologin-btn-link') as HTMLButtonElement

  overlay.appendChild(card)

  let opened = false
  let destroyed = false

  function close(): void {
    if (!opened) return
    opened = false
    // 关闭时清掉密码：节点被保留复用，明文密码不应留在 DOM 里
    passwordInput.value = ''
    overlay.style.display = 'none'
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay)
  }

  function open(): void {
    if (destroyed || opened) return
    ensureStyle()
    opened = true
    errorEl.textContent = ''
    document.body.appendChild(overlay)
    overlay.style.display = 'flex'
    accountInput.focus()
  }

  function destroy(): void {
    if (destroyed) return
    destroyed = true
    close()
    form.removeEventListener('submit', onSubmit)
    fallbackBtn.removeEventListener('click', onFallback)
    overlay.removeEventListener('mousedown', onOverlayDown)
  }

  async function onSubmit(e: Event): Promise<void> {
    e.preventDefault()
    if (submitBtn.disabled) return
    const account = accountInput.value.trim()
    const password = passwordInput.value
    if (!account || !password) {
      errorEl.textContent = '请输入账号和密码'
      return
    }
    submitBtn.disabled = true
    submitBtn.textContent = '登录中…'
    errorEl.textContent = ''
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    const timer = controller ? window.setTimeout(() => controller.abort(), LOGIN_TIMEOUT_MS) : undefined
    try {
      const resp = await fetch(options.endpoint, {
        method: 'POST',
        credentials: 'include',
        // 账号密码走 JSON RequestBody，避免明文出现在 URL / 日志 / Referer 中
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ account, password }),
        signal: controller ? controller.signal : undefined
      })
      const text = await resp.text()
      let parsed: any = null
      try { parsed = text ? JSON.parse(text) : null } catch (err) { /* 非 JSON 响应 */ }
      const { success, message } = parseBody(parsed)
      if (!resp.ok || !success) {
        errorEl.textContent = message || (resp.ok ? '账号或密码错误' : '登录失败（HTTP ' + resp.status + '）')
        return
      }
      // SSO 会话已建立：借它静默重建本端会话（无 document 导航）
      if (options.auth) {
        const restored = await options.auth.silentLogin()
        if (!restored) {
          errorEl.textContent = '已登录 SSO，但本端会话重建失败（可能跨站受限），请点击下方「前往统一登录（新页面）」完成登录'
          console.warn('[sso] 弹窗登录成功，但本端会话静默重建失败（可能跨站受限）')
          return
        }
      }
      close()
      options.onSuccess?.()
    } catch (err) {
      errorEl.textContent = '网络异常或请求超时，请重试；也可前往统一登录页'
      console.warn('[sso] 弹窗登录请求失败', err)
    } finally {
      if (timer !== undefined) window.clearTimeout(timer)
      submitBtn.disabled = false
      submitBtn.textContent = '登 录'
    }
  }

  function onFallback(): void {
    close()
    options.auth?.redirectToSso()
  }

  function onOverlayDown(e: MouseEvent): void {
    if (e.target === overlay) close()
  }

  form.addEventListener('submit', onSubmit)
  fallbackBtn.addEventListener('click', onFallback)
  overlay.addEventListener('mousedown', onOverlayDown)

  return { open, close, destroy }
}
