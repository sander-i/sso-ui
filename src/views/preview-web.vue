<script lang="ts" setup>
import { onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { initTheme } from '@/themes'
import ThemeControl from '@/components/ThemeControl.vue'
import LoginShell from '@/components/layout/LoginShell.vue'
import LoginFormCard from '@/components/login/LoginFormCard.vue'
import RegisterFormCard from '@/components/login/RegisterFormCard.vue'
import { useLoginSkin } from '@/components/login/useLoginSkin'
import { useClientTheme } from '@/customization/useClientTheme'
import { applyPreviewClock, previewClientId } from '@/customization/preview'
import { brand, layout } from '@/themes/themeStore'

const route = useRoute()
const router = useRouter()

/** 退出预览：优先返回上一页（定制页），否则回到应用列表 */
function exitPreview() {
  if (window.history.length > 1) router.back()
  else router.push('/apps')
}

// Web 登录页样式定制（与真实 /login 共用同一套解析）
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

const loginForm = reactive({ account: '', pass: '' })
const registerForm = reactive({ nickname: '', mobile: '', email: '', pass: '', confirmPass: '' })
const displayComponents = ref<'login' | 'register'>('login')

// 预览页：登录/注册仅作演示，不发真实请求
function onSubmit() {}
function onRegister() {}
function switchComponents() {
  displayComponents.value = displayComponents.value === 'login' ? 'register' : 'login'
}
function scanningCode(kind: 'qq' | 'wx') {
  console.log('扫描二维码功能', kind)
}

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
  initTheme()
  loadCustomization()
})
</script>

<template>
  <div class="flex sso-viewport-fill flex-col overflow-hidden bg-[var(--ds-color-bg)]">
    <header
      class="flex h-11 shrink-0 items-center gap-3 border-b border-[var(--ds-color-border)] bg-[var(--sso-surface)] px-4 text-[var(--ds-color-text)]"
    >
      <span class="rounded-[var(--ds-radius-sm)] bg-[var(--ds-color-accent)] px-2 py-0.5 text-xs font-bold text-[var(--ds-color-bg)]">
        预览模式
      </span>
      <span class="min-w-0 flex-1 truncate text-[13px] text-[var(--ds-color-text-muted)]">
        Web 登录页（与真实 /login 完全一致）
      </span>
      <el-button size="small" @click="exitPreview">退出预览</el-button>
    </header>

    <div class="min-h-0 flex-1">
      <LoginShell :vars="vars" :left-image="leftImage" contained :layout="layout" :footer="brand?.footer || ''">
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
          :align="align"
          @submit="onRegister"
          @switch="switchComponents"
          @icon-error="onIconError"
        />
      </LoginShell>
    </div>
  </div>
</template>
