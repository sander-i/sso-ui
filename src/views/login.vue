<script lang="ts" setup>
import { onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getVerify, postLogin, postRegister } from '@/request/apis/kisso/html5'
import { ElMessage } from 'element-plus'
import { extractErrorMessage, loginErrorMessage } from '@/utils/loginError'
import { resolveRedirect } from '@/utils/redirect'
import ThemeControl from '@/components/ThemeControl.vue'
import LoginShell from '@/components/layout/LoginShell.vue'
import LoginFormCard from '@/components/login/LoginFormCard.vue'
import RegisterFormCard from '@/components/login/RegisterFormCard.vue'
import { useLoginSkin } from '@/components/login/useLoginSkin'
import { useClientTheme } from '@/customization/useClientTheme'
import { brand, layout } from '@/themes/themeStore'

const route = useRoute()
const router = useRouter()

const {
  title: loginTitle,
  iconOk,
  icon,
  onIconError,
  accountPlaceholder,
  passPlaceholder,
  vars,
  formOpacity,
  leftImage,
  align,
  allowRegister,
  applyCustomization,
} = useLoginSkin('web')

interface LoginForm {
  account: string
  pass: string
}

interface RegisterForm {
  nickname: string
  mobile: string
  email: string
  pass: string
  confirmPass: string
}

// 默认留空：硬编码演示账号会随构建进入生产包
const loginForm = reactive<LoginForm>({ account: '', pass: '' })
const registerForm = reactive<RegisterForm>({ nickname: '', mobile: '', email: '', pass: '', confirmPass: '' })

const loginSubmitting = ref(false)
const registerSubmitting = ref(false)
const displayComponents = ref<'login' | 'register'>('login')

/**
 * recover 回跳允许清单：逗号分隔，支持 origin（如 http://127.0.0.1:9999）或协议（如 guardapp:）。
 * 默认空：跨域与自定义协议一律拒绝，仅同源回跳（与改造前行为一致）；
 * 旧版跨域 recover 集成需由部署方显式配置 VITE_SSO_RECOVER_ORIGINS。
 */
const recoverAllowList = (): string[] =>
  String(import.meta.env.VITE_SSO_RECOVER_ORIGINS || '')
    .split(',')
    .map(item => item.trim().replace(/\/+$/, ''))
    .filter(Boolean)

/** 解析 recover 目标：同源或命中允许清单才放行，避免 token 外泄 */
const resolveRecoverTarget = (raw: string): string | null => {
  let target: URL
  try {
    target = new URL(raw, window.location.origin)
  } catch {
    return null
  }
  if (target.origin === window.location.origin) return target.toString()
  const allow = recoverAllowList()
  const allowed = target.protocol === 'http:' || target.protocol === 'https:'
    ? allow.includes(target.origin)
    : allow.includes(target.protocol)
  return allowed ? target.toString() : null
}

/** 在已校验的 recover 地址上追加 token */
const appendRecoverToken = (target: string, token: string): string | null => {
  try {
    const url = new URL(target)
    url.searchParams.set('token', token)
    return url.toString()
  } catch {
    return null
  }
}

/**
 * 登录成功后的统一回跳处理（优先级：redirect > recover > 首页）
 * - redirect：SSO authorize 跳转登录页时携带的完整授权地址（OAuth2 接入方回跳）
 * - recover：旧版 recover 回调模式（拼接 token）；同源直通，跨域/自定义协议需显式配置允许清单
 */
const processRedirect = (token?: unknown) => {
  const target = resolveRedirect(route.query.redirect)
  if (target) {
    window.location.href = target
    return
  }
  // 兼容旧版 recover 回调模式
  const recover = route.query.recover
  if (recover !== undefined && typeof recover === 'string' && token) {
    const base = resolveRecoverTarget(recover)
    const url = base ? appendRecoverToken(base, String(token)) : null
    if (url) {
      window.location.href = url
      return
    }
    console.warn('recover 回跳地址不在信任清单内，已忽略')
    ElMessage.warning('recover 回跳地址未被信任，已取消跳转；请在 VITE_SSO_RECOVER_ORIGINS 中配置允许的来源')
  }
  router.push('/')
}

const verifyLogin = () => {
  getVerify().then(res => {
    if (res.data != null) {
      processRedirect(res.data)
    }
  }).catch(err => {
    console.error(err)
  })
}

let verifyTimer: number | undefined

onMounted(() => {
  verifyLogin()
  loadCustomization()
  // 30s 一次即可：登录页只是等待其它标签页完成登录，5s 会在每个标签页产生
  // ~12 次/分钟的 verify 请求，且与 auth-watchdog 的轮询叠加
  verifyTimer = window.setInterval(verifyLogin, 30000)
})

onUnmounted(() => {
  if (verifyTimer) window.clearInterval(verifyTimer)
})

/**
 * 解析定制化所需的 client_id：
 * 优先 getCustomization 直传的 client_id，其次从 redirect（authorize 完整地址）里取。
 */
const resolveClientId = (): string => {
  const direct = route.query.client_id
  if (typeof direct === 'string' && direct.length > 0) return direct
  const redirect = route.query.redirect
  if (typeof redirect === 'string' && redirect.length > 0) {
    try {
      const target = new URL(redirect, window.location.origin)
      return target.searchParams.get('client_id') || ''
    } catch {
      return ''
    }
  }
  return ''
}

// 定制化：缓存优先 + 失败降级，不阻塞登录
const { load: loadClientTheme } = useClientTheme()
const loadCustomization = () => {
  const clientId = resolveClientId()
  if (!clientId) return
  loadClientTheme(clientId, data => applyCustomization(data))
}

const showLoginError = (message?: string) => {
  const text = loginErrorMessage(message)
  ElMessage.error(text)
}

const onSubmit = () => {
  if (loginSubmitting.value) return
  if (!loginForm.account || !loginForm.pass) {
    // 空账号/密码不再弹提示，也不再写进表单内错误区（用户要求：表单中不展示该类信息）
    return
  }
  loginSubmitting.value = true
  postLogin(loginForm.account, loginForm.pass).then(res => {
    if (res && res.data != null) {
      processRedirect(res.data)
      return
    }
    showLoginError(res && (res.message || res.msg))
  }).catch(err => {
    console.error(err)
    showLoginError(extractErrorMessage(err))
  }).finally(() => {
    loginSubmitting.value = false
  })
}

const onRegister = () => {
  if (registerSubmitting.value) return
  const username = (registerForm.nickname || '').trim()
  if (!username) {
    ElMessage.warning('请输入昵称')
    return
  }
  if (!registerForm.pass) {
    ElMessage.warning('请输入密码')
    return
  }
  if (registerForm.pass !== registerForm.confirmPass) {
    ElMessage.warning('两次输入的密码不一致')
    return
  }
  const mobile = (registerForm.mobile || '').trim()
  const email = (registerForm.email || '').trim()
  if (!mobile && !email) {
    ElMessage.warning('手机号或邮箱至少填写一项')
    return
  }
  if (mobile && !/^1[3-9]\d{9}$/.test(mobile)) {
    ElMessage.warning('手机号格式不正确')
    return
  }
  if (email && !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) {
    ElMessage.warning('邮箱格式不正确')
    return
  }
  registerSubmitting.value = true
  postRegister(username, registerForm.pass, mobile, email).then(res => {
    if (res && res.success) {
      const account = typeof res.data === 'string' ? res.data : (res.data && res.data.account)
      if (account) {
        loginForm.account = String(account)
        ElMessage.success('注册成功，登录账号：' + account + '（已自动填入，请使用该账号登录）')
      } else {
        ElMessage.success('注册成功，请登录')
      }
      registerForm.nickname = ''
      registerForm.mobile = ''
      registerForm.email = ''
      registerForm.pass = ''
      registerForm.confirmPass = ''
      displayComponents.value = 'login'
    } else {
      ElMessage.error((res && (res.message || res.msg)) || '注册失败')
    }
  }).catch(err => {
    console.error(err)
    ElMessage.error(extractErrorMessage(err) || '注册失败，请稍后重试')
  }).finally(() => {
    registerSubmitting.value = false
  })
}

const switchComponents = () => {
  displayComponents.value = displayComponents.value === 'login' ? 'register' : 'login'
}

const scanningCode = (kind: 'qq' | 'wx') => {
  console.log('扫描二维码功能', kind)
}
</script>

<template>
  <LoginShell :vars="vars" :left-image="leftImage" :layout="layout" :footer="brand?.footer || ''">
    <template #theme>
      <ThemeControl />
    </template>

    <LoginFormCard
      v-show="displayComponents === 'login'"
      :title="loginTitle"
      :icon="icon"
      :icon-ok="iconOk"
      v-model:account="loginForm.account"
      v-model:password="loginForm.pass"
      :account-placeholder="accountPlaceholder"
      :pass-placeholder="passPlaceholder"
      :loading="loginSubmitting"
      :allow-register="allowRegister"
      :align="align"
      :form-opacity="formOpacity"
      @submit="onSubmit"
      @switch="switchComponents"
      @social="scanningCode"
      @icon-error="onIconError"
    />

    <RegisterFormCard
      v-show="displayComponents === 'register'"
      :icon="icon"
      :icon-ok="iconOk"
      v-model:nickname="registerForm.nickname"
      v-model:mobile="registerForm.mobile"
      v-model:email="registerForm.email"
      v-model:password="registerForm.pass"
      v-model:confirm-password="registerForm.confirmPass"
      :loading="registerSubmitting"
      :align="align"
      @submit="onRegister"
      @switch="switchComponents"
      @icon-error="onIconError"
    />
  </LoginShell>
</template>
