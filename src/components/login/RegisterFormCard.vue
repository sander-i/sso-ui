<script setup lang="ts">
import { computed } from 'vue'
import { Iphone, Lock, Message, User } from '@element-plus/icons-vue'
import { resolved } from '@/themes/themeStore'
import { FESTIVE_META, isFestiveSkin } from '@/themes/festive'
import HolidayHeader from '@/components/theme/HolidayHeader.vue'
import type { LoginAlign } from './useLoginSkin'

const props = withDefaults(
  defineProps<{
    nickname: string
    /** 联系方式（可选；桌面端 / 预览页未传时为空，仍渲染输入框） */
    mobile?: string
    email?: string
    password: string
    confirmPassword: string
    loading?: boolean
    align?: LoginAlign
    icon?: string
    iconOk?: boolean
    hideHeader?: boolean
  }>(),
  {
    mobile: '',
    email: '',
    loading: false,
    align: 'center',
    icon: '',
    iconOk: false,
    hideHeader: false,
  },
)

const emit = defineEmits<{
  'update:nickname': [value: string]
  'update:mobile': [value: string]
  'update:email': [value: string]
  'update:password': [value: string]
  'update:confirmPassword': [value: string]
  submit: []
  switch: []
  'icon-error': [event: Event]
}>()

const textAlign = computed(() => props.align)
const alignItems = computed(() =>
  props.align === 'left' ? 'flex-start' : props.align === 'right' ? 'flex-end' : 'center',
)

const festiveSkin = computed(() => (isFestiveSkin(resolved.value.skin) ? resolved.value.skin : null))
const festive = computed(() => (festiveSkin.value ? FESTIVE_META[festiveSkin.value] : null))
</script>

<template>
  <div class="flex w-full flex-col">
    <HolidayHeader v-if="!hideHeader && festiveSkin" :skin="festiveSkin" title="注册" />

    <header v-if="!hideHeader && !festiveSkin" class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div class="min-w-0" :style="{ textAlign }">
        <img
          v-if="iconOk && icon"
          :src="icon"
          alt=""
          class="mb-3 h-9 max-w-[13.75rem] object-contain"
          @error="emit('icon-error', $event)"
        />
        <h1 class="text-[1.714rem] font-semibold leading-tight text-[var(--ds-color-text)]">
          注册
        </h1>
      </div>
      <div class="shrink-0 text-sm text-[var(--ds-color-text-muted)]">
        已有账号？
        <button
          type="button"
          class="sso-focus-ring cursor-pointer appearance-none rounded-[var(--ds-radius-sm)] border-0 bg-transparent p-0 font-medium text-[var(--ds-color-accent)] hover:underline"
          @click="emit('switch')"
        >
          前往登录
        </button>
      </div>
    </header>

    <div class="flex w-full flex-col" :class="festiveSkin ? 'mt-1' : 'mt-8'" :style="{ alignItems }">
      <div class="w-full max-w-[20rem]">
        <el-form class="sso-login-form" @submit.prevent="emit('submit')">
          <el-form-item>
            <el-input
              :model-value="nickname"
              placeholder="昵称"
              size="large"
              autocomplete="off"
              :prefix-icon="User"
              @update:model-value="emit('update:nickname', $event)"
            />
          </el-form-item>
          <el-form-item>
            <el-input
              :model-value="mobile"
              placeholder="手机号（与邮箱二选一）"
              size="large"
              autocomplete="off"
              :prefix-icon="Iphone"
              @update:model-value="emit('update:mobile', $event)"
            />
          </el-form-item>
          <el-form-item>
            <el-input
              :model-value="email"
              placeholder="邮箱（与手机号二选一）"
              size="large"
              autocomplete="off"
              :prefix-icon="Message"
              @update:model-value="emit('update:email', $event)"
            />
          </el-form-item>
          <el-form-item>
            <el-input
              :model-value="password"
              placeholder="密码（8-20位字母数字）"
              type="password"
              size="large"
              autocomplete="off"
              show-password
              :prefix-icon="Lock"
              @update:model-value="emit('update:password', $event)"
            />
          </el-form-item>
          <el-form-item>
            <el-input
              :model-value="confirmPassword"
              placeholder="确认密码"
              type="password"
              size="large"
              autocomplete="off"
              show-password
              :prefix-icon="Lock"
              @update:model-value="emit('update:confirmPassword', $event)"
              @keyup.enter="emit('submit')"
            />
          </el-form-item>
          <el-button
            class="sso-login-submit mt-2 w-full"
            type="primary"
            size="large"
            native-type="submit"
            :loading="loading"
            @click="emit('submit')"
          >
            注册
          </el-button>
          <div v-if="festive && !hideHeader" class="sso-fest-links">
            <span>已有账号？</span>
            <button type="button" @click="emit('switch')">前往登录</button>
          </div>
          <p v-if="festive" class="sso-fest-wish">{{ festive.wish }}</p>
        </el-form>
      </div>
    </div>
  </div>
</template>
