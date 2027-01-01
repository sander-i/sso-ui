// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

import { computed, reactive, ref, unref, type Ref } from 'vue'

export type LoginSkinSection = 'web' | 'android'
export type LoginAlign = 'left' | 'center' | 'right'

interface LoginSkinData {
  background: string
  icon: string
  title: string
  /** 旧版输入框文案（账号/密码按「/」拆分；保留兼容） */
  inputPlaceholder: string
  accountPlaceholder: string
  passwordPlaceholder: string
  /** 旧版透明度（登录表单包裹层；保留兼容） */
  opacity: number
  /** 分控件透明度：background/form/input/button/leftImage，0-100 */
  opacities: Record<string, number>
  align: LoginAlign
  /** 登录框左侧配图；缺省用内置默认图 */
  leftImage: string
}

const DEFAULT_OPACITIES: Record<string, number> = {
  background: 100,
  form: 100,
  input: 100,
  button: 100,
  // 左图为透明抠图，人物保持 100% 清晰
  leftImage: 100,
}

function emptySkin(): LoginSkinData {
  return {
    background: '',
    icon: '',
    title: '',
    inputPlaceholder: '',
    accountPlaceholder: '',
    passwordPlaceholder: '',
    opacity: 100,
    opacities: { ...DEFAULT_OPACITIES },
    align: 'left',
    leftImage: '',
  }
}

interface UseLoginSkinOptions {
  /** 未配置标题时的兜底（可传 computed） */
  titleFallback?: string | Ref<string>
}

/**
 * Web / Android 登录页定制化解析（合并原 login.vue 与 preview-web.vue 的重复实现）。
 * 只负责把 `getCustomization` 的响应转成展示字段与 CSS 变量，不发请求。
 */
export function useLoginSkin(section: LoginSkinSection, options: UseLoginSkinOptions = {}) {
  const skin = reactive<LoginSkinData>(emptySkin())
  const allowRegister = ref(false)
  const brokenIconSrc = ref('')

  const title = computed(() => {
    const custom = skin.title.trim()
    if (custom) return custom
    const fallback = options.titleFallback ? unref(options.titleFallback) : ''
    return fallback || (section === 'web' ? '登录' : '账号密码登录')
  })

  const iconOk = computed(() => !!skin.icon && skin.icon !== brokenIconSrc.value)

  function onIconError(e: Event): void {
    const el = e.target as HTMLImageElement
    brokenIconSrc.value = el.getAttribute('src') || ''
  }

  const placeholderParts = computed(() => {
    const raw = skin.inputPlaceholder.trim()
    if (!raw) return []
    return raw.split('/').map(s => s.trim()).filter(s => s.length > 0)
  })

  const accountPlaceholder = computed(() => {
    const explicit = skin.accountPlaceholder.trim()
    if (explicit) return explicit
    if (section === 'android') return skin.inputPlaceholder.trim() || '输入账号'
    return placeholderParts.value[0] || '账号'
  })

  const passPlaceholder = computed(() => {
    const explicit = skin.passwordPlaceholder.trim()
    if (explicit) return explicit
    const parts = placeholderParts.value
    if (section === 'android') {
      const raw = skin.inputPlaceholder.trim()
      if (!raw) return '输入密码'
      return parts.length > 1 ? parts[1] : raw
    }
    return parts.length > 1 ? parts[1] : parts[0] || '密码'
  })

  function opacityOf(key: string): number {
    const value = skin.opacities[key]
    const fallback = DEFAULT_OPACITIES[key] ?? 100
    const n = typeof value === 'number' ? value : fallback
    return Math.max(0, Math.min(100, n))
  }

  /** 旧契约：--login-bg-override / -bg-opacity / -input-opacity / -button-opacity / -left-opacity */
  const vars = computed<Record<string, string>>(() => {
    const style: Record<string, string> = {
      '--login-bg-opacity': String(opacityOf('background')),
      '--login-input-opacity': String(opacityOf('input') / 100),
      '--login-button-opacity': String(opacityOf('button') / 100),
    }
    // 左图不透明度只在平台定制里显式配了才写，否则交给主题令牌
    // （--login-left-opacity-theme，深浅各一档），避免写死值把主题覆盖掉。
    const leftConfigured = typeof skin.opacities.leftImage === 'number'
      && skin.opacities.leftImage !== DEFAULT_OPACITIES.leftImage
    if (leftConfigured) {
      style['--login-left-opacity'] = String(opacityOf('leftImage') / 100)
    }
    const bg = skin.background.trim()
    if (bg) {
      // normalize 已把 background 收敛为图片 URL / 渐变 / 纯色三种形态
      if (/gradient\s*\(/i.test(bg)) {
        style['--login-bg-override'] = bg
      } else if (/^#|^[a-z]{3,20}$/i.test(bg)) {
        style['--login-bg-color'] = bg
      } else {
        style['--login-bg-override'] = 'url("' + bg + '")'
        style['--login-bg-size'] = 'cover'
      }
    }
    return style
  })

  const formOpacity = computed(() => String(opacityOf('form') / 100))
  const leftImage = computed(() => skin.leftImage.trim())

  const alignMap: Record<LoginAlign, string> = {
    left: 'flex-start',
    center: 'center',
    right: 'flex-end',
  }
  const align = computed<LoginAlign>(() => skin.align)
  const alignItems = computed(() => alignMap[skin.align] || 'center')

  function applyCustomization(data: unknown): void {
    const payload = (data ?? {}) as {
      features?: { allowRegister?: boolean }
      brand?: { logo?: string; title?: string }
      web?: Record<string, unknown>
      style?: Record<string, unknown>
      android?: Record<string, unknown>
    }
    allowRegister.value = payload.features?.allowRegister === true
    const raw = section === 'web'
      ? (payload.web || payload.style || {})
      : (payload.android || {})
    // v2 品牌字段是各端的兜底：平台只配了 brand 时仍能显示 logo/标题
    const brandLogo = typeof payload.brand?.logo === 'string' ? payload.brand.logo : ''
    const brandTitle = typeof payload.brand?.title === 'string' ? payload.brand.title : ''

    const str = (key: string): string => (typeof raw[key] === 'string' ? (raw[key] as string) : '')
    const num = (key: string): number => (typeof raw[key] === 'number' ? (raw[key] as number) : 100)

    skin.background = str('background')
    skin.icon = str('icon') || brandLogo
    skin.title = str('title') || brandTitle
    skin.inputPlaceholder = str('inputPlaceholder')
    skin.accountPlaceholder = str('accountPlaceholder')
    skin.passwordPlaceholder = str('passwordPlaceholder')
    skin.opacity = num('opacity')

    const opacities: Record<string, number> = { ...DEFAULT_OPACITIES }
    const rawOpacities = raw.opacities
    if (rawOpacities && typeof rawOpacities === 'object') {
      for (const [key, value] of Object.entries(rawOpacities as Record<string, unknown>)) {
        if (typeof value === 'number') opacities[key] = value
      }
    }
    // 兼容旧字段：opacity 等价于登录表单包裹层透明度（仅当新字段未显式配置 form 时兜底）
    if (typeof raw.opacity === 'number' && !(raw.opacities && typeof (raw.opacities as Record<string, unknown>).form === 'number')) {
      opacities.form = raw.opacity
    }
    skin.opacities = opacities
    skin.align = raw.align === 'left' || raw.align === 'right' ? raw.align : 'left'
    skin.leftImage = str('leftImage')
  }

  return {
    skin,
    allowRegister,
    title,
    iconOk,
    icon: computed(() => skin.icon),
    onIconError,
    accountPlaceholder,
    passPlaceholder,
    vars,
    formOpacity,
    leftImage,
    align,
    alignItems,
    applyCustomization,
  }
}
