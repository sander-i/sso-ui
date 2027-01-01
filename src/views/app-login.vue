<script lang="ts" setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getVerify, postLogin, postRegister } from '@/request/apis/kisso/html5'
import { ElMessage } from 'element-plus'
import { extractErrorMessage, loginErrorMessage } from '@/utils/loginError'
import LoginShell from '@/components/layout/LoginShell.vue'
import LoginFormCard from '@/components/login/LoginFormCard.vue'
import RegisterFormCard from '@/components/login/RegisterFormCard.vue'
import { useLoginSkin } from '@/components/login/useLoginSkin'
import { useClientTheme } from '@/customization/useClientTheme'
import { previewClientId } from '@/customization/preview'
import { resolveRedirect } from '@/utils/redirect'

const route = useRoute()
const router = useRouter()

/** 未配置标题时：优先应用名（OAuth 跳转追加的 client_name），其次默认文案 */
const titleFallback = computed(() => {
  const name = route.query.client_name
  return typeof name === 'string' && name.length > 0 ? name : '账号密码登录'
})

// Android 登录页样式定制（与预览共用同一套解析）
const {
  title: appName,
  iconOk,
  icon,
  onIconError,
  accountPlaceholder,
  passPlaceholder,
  vars,
  formOpacity,
  align,
  allowRegister,
  applyCustomization,
} = useLoginSkin('android', { titleFallback })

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

const loginForm = reactive<LoginForm>({ account: '', pass: '' })
const registerForm = reactive<RegisterForm>({ nickname: '', mobile: '', email: '', pass: '', confirmPass: '' })
const loading = ref(false)
const registerLoading = ref(false)
const displayComponents = ref<'login' | 'register'>('login')

const switchComponents = () => {
  displayComponents.value = displayComponents.value === 'login' ? 'register' : 'login'
}

// allowRegister 初始为 true，定制化异步返回后才可能变为 false。
// 若用户在此之前已切到注册页，两张卡都会隐藏且 tab 行消失，页面卡死 —— 回落到登录页。
watch(allowRegister, allowed => {
  if (!allowed) displayComponents.value = 'login'
})

const tabs = computed(() =>
  allowRegister.value
    ? [{ key: 'login' as const, label: '登录' }, { key: 'register' as const, label: '注册' }]
    : [{ key: 'login' as const, label: '登录' }],
)

const switchTo = (key: 'login' | 'register') => {
  if (key === 'register' && !allowRegister.value) return
  displayComponents.value = key
}

const goResetPassword = () => {
  // 带上 redirect / client_id，重置成功返回后仍能回跳应用
  router.push({ path: '/app/reset-password', query: route.query })
}

// 定制化：client_id 来自跳转链接（OAuthController 原生跳转会追加）。
// 缓存优先 + 失败降级为默认样式，不阻塞登录。
const { load: loadClientTheme } = useClientTheme()
const loadCustomization = () => {
  const clientId = previewClientId(route.query as Record<string, unknown>)
  if (!clientId) return
  loadClientTheme(clientId, data => applyCustomization(data))
}

const afterLoginSuccess = () => {
  // 授权跳转带 redirect 参数，登录成功后回跳（仅允许同源 / authorize，防开放重定向）
  const target = resolveRedirect(route.query.redirect)
  if (target) {
    window.location.href = target
    return
  }
  // 未登录期间停留在本页：无合法回跳地址时通过消息通知提示，不写表单内错误区
  ElMessage.error('缺少有效的回跳地址，请从应用内重新打开登录页')
  loading.value = false
}

const verifyLogin = () => {
  getVerify().then(res => {
    if (res.data != null) {
      afterLoginSuccess()
    }
  }).catch(() => {
  })
}

onMounted(() => {
  verifyLogin()
  loadCustomization()
})

const onSubmit = () => {
  if (loading.value) {
    return
  }
  loading.value = true
  postLogin(loginForm.account, loginForm.pass).then(res => {
    if (res && res.data != null) {
      afterLoginSuccess()
      return
    }
    // 账号/密码类错误统一友好文案，其它错误直接展示服务端返回信息；仅走消息通知
    ElMessage.error(loginErrorMessage(res && (res.message || res.msg)))
    loading.value = false
  }).catch(err => {
    console.error(err)
    ElMessage.error(loginErrorMessage(extractErrorMessage(err)))
    loading.value = false
  })
}

const onSubmitRegister = () => {
  if (registerLoading.value) return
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
  registerLoading.value = true
  postRegister(username, registerForm.pass, mobile, email).then(res => {
    if (res && res.success) {
      const account = res.data && res.data.account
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
    registerLoading.value = false
  })
}
</script>

<template>
  <!-- 原生端登录页不展示 SSO 品牌元素：无页脚、无 SSO 徽标、无主题控件 -->
  <LoginShell variant="mobile" :vars="vars" :show-footer="false" banner>
    <!-- 登录 / 注册 tab（手机端由父级承担，Card 组件本身不渲染 header） -->
    <div
      v-if="tabs.length > 1"
      data-testid="login-tab-row"
      class="mb-2 grid grid-cols-2 border-b border-[var(--ds-color-border)]"
    >
      <button
        v-for="tab in tabs"
        :key="tab.key"
        type="button"
        class="sso-focus-ring cursor-pointer appearance-none border-0 bg-transparent py-3 text-base font-medium transition-colors"
        :class="displayComponents === tab.key
          ? 'text-[var(--ds-color-accent)] border-b-2 border-[var(--ds-color-accent)]'
          : 'text-[var(--ds-color-text-muted)]'"
        @click="switchTo(tab.key)"
      >
        {{ tab.label }}
      </button>
    </div>

    <LoginFormCard
      v-show="displayComponents === 'login'"
      hide-header
      show-forgot
      :title="appName"
      :icon="icon"
      :icon-ok="iconOk"
      v-model:account="loginForm.account"
      v-model:password="loginForm.pass"
      :account-placeholder="accountPlaceholder"
      :pass-placeholder="passPlaceholder"
      :loading="loading"
      :allow-register="allowRegister"
      :align="align"
      :form-opacity="formOpacity"
      :show-social="false"
      @submit="onSubmit"
      @switch="switchComponents"
      @forgot="goResetPassword"
      @icon-error="onIconError"
    />

    <RegisterFormCard
      v-show="allowRegister && displayComponents === 'register'"
      hide-header
      :icon="icon"
      :icon-ok="iconOk"
      v-model:nickname="registerForm.nickname"
      v-model:mobile="registerForm.mobile"
      v-model:email="registerForm.email"
      v-model:password="registerForm.pass"
      v-model:confirm-password="registerForm.confirmPass"
      :loading="registerLoading"
      :align="align"
      @submit="onSubmitRegister"
      @switch="switchComponents"
      @icon-error="onIconError"
    />
  </LoginShell>
</template>
