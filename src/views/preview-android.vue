<script lang="ts" setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import LoginShell from '@/components/layout/LoginShell.vue'
import LoginFormCard from '@/components/login/LoginFormCard.vue'
import RegisterFormCard from '@/components/login/RegisterFormCard.vue'
import { useLoginSkin } from '@/components/login/useLoginSkin'
import { useClientTheme } from '@/customization/useClientTheme'
import { applyPreviewClock, previewClientId } from '@/customization/preview'

const route = useRoute()
const router = useRouter()

/** 退出预览：优先返回上一页（定制页），否则回到应用列表 */
function exitPreview() {
  if (window.history.length > 1) router.back()
  else router.push('/apps')
}

// Android 登录页样式定制（与真实 /app/login 共用同一套解析）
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
} = useLoginSkin('android')

const loginForm = reactive({ account: '', pass: '' })
const registerForm = reactive({ nickname: '', mobile: '', email: '', pass: '', confirmPass: '' })
const displayComponents = ref<'login' | 'register'>('login')

// 预览页：不发真实请求
function onSubmit() {}
function onRegister() {}
function switchComponents() {
  displayComponents.value = displayComponents.value === 'login' ? 'register' : 'login'
}

const tabs = [
  { key: 'login' as const, label: '登录' },
  { key: 'register' as const, label: '注册' },
]

// 预览页无路由跳转：仅提示
const onForgot = () => {
  ElMessage.info('预览模式不跳转，真实页面会打开重置密码页')
}

// 常见 Android 机型逻辑分辨率（与真实移动端一致）
const ANDROID_DEVICES = [
  { key: '360x640', label: '360×640', width: 360, height: 640 },
  { key: '360x800', label: '360×800', width: 360, height: 800 },
  { key: '412x915', label: '412×915', width: 412, height: 915 },
]
const androidDeviceKey = ref('360x800')
const androidDevice = computed(() => ANDROID_DEVICES.find(d => d.key === androidDeviceKey.value) || ANDROID_DEVICES[1])
const androidDeviceStyle = computed(() => ({
  width: androidDevice.value.width + 'px',
  height: androidDevice.value.height + 'px',
}))

// 定制化：缓存优先；?at= / ?tz= 模拟任意时刻与平台时区
const { load: loadClientTheme } = useClientTheme()

const loadCustomization = () => {
  const query = route.query as Record<string, unknown>
  // 先按时区/时刻冻结一次，接口失败也能模拟
  applyPreviewClock(query)
  const clientId = previewClientId(query)
  if (!clientId) return
  loadClientTheme(clientId, data => {
    applyCustomization(data)
    applyPreviewClock(query, data)
  })
}

onMounted(() => {
  loadCustomization()
})
</script>

<template>
  <div class="flex sso-viewport-fill flex-col overflow-hidden bg-[var(--ds-color-bg)]">
    <header
      class="flex h-13 shrink-0 items-center gap-3 border-b border-[var(--ds-color-border)] bg-[var(--sso-surface)] px-4 text-[var(--ds-color-text)]"
    >
      <span class="rounded-[var(--ds-radius-sm)] bg-[var(--ds-color-accent)] px-2 py-0.5 text-xs font-bold text-[var(--ds-color-bg)]">
        预览模式
      </span>
      <span class="min-w-0 flex-1 truncate text-[13px] text-[var(--ds-color-text-muted)]">
        Android 登录页（与真实 /app/login 完全一致）
      </span>
      <el-radio-group v-model="androidDeviceKey" size="small">
        <el-radio-button v-for="d in ANDROID_DEVICES" :key="d.key" :value="d.key">{{ d.label }}</el-radio-button>
      </el-radio-group>
      <el-button size="small" @click="exitPreview">退出预览</el-button>
    </header>

    <div class="grid flex-1 place-items-center overflow-auto p-6">
      <div
        class="overflow-hidden rounded-[2rem] border-[10px] border-[#11151c] bg-[#11151c] shadow-[0_24px_64px_rgba(0,0,0,.32)]"
        :style="androidDeviceStyle"
      >
        <LoginShell variant="mobile" :vars="vars" contained :show-footer="false" banner>
          <!-- 登录 / 注册 tab（与真实 /app/login 一致，由父级承担） -->
          <div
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
              @click="switchComponents"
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
            :allow-register="allowRegister"
            :align="align"
            :form-opacity="formOpacity"
            :show-social="false"
            @submit="onSubmit"
            @switch="switchComponents"
            @forgot="onForgot"
            @icon-error="onIconError"
          />

          <RegisterFormCard
            v-show="displayComponents === 'register'"
            hide-header
            :icon="icon"
            :icon-ok="iconOk"
            v-model:nickname="registerForm.nickname"
            v-model:mobile="registerForm.mobile"
            v-model:email="registerForm.email"
            v-model:password="registerForm.pass"
            v-model:confirm-password="registerForm.confirmPass"
            :align="align"
            @submit="onRegister"
            @switch="switchComponents"
            @icon-error="onIconError"
          />
        </LoginShell>
      </div>
    </div>
  </div>
</template>
