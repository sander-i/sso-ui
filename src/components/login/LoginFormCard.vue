<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { Key, Lock, Present, User } from '@element-plus/icons-vue'
import { fetchWeatherNow, WEATHER_ICON, WEATHER_WISH, type WeatherNow } from '@/common/weather'
import { resolved } from '@/themes/themeStore'
import { FESTIVE_META, isFestiveSkin } from '@/themes/festive'
import { isBirthdaySkin } from '@/themes/holidays'
import HolidayHeader from '@/components/theme/HolidayHeader.vue'
import type { LoginAlign } from './useLoginSkin'

const props = withDefaults(
  defineProps<{
    title: string
    account: string
    password: string
    accountPlaceholder: string
    passPlaceholder: string
    loading?: boolean
    allowRegister?: boolean
    align?: LoginAlign
    formOpacity?: string
    icon?: string
    iconOk?: boolean
    /** 图标缺失时的文字徽标（Android 端历史外观） */
    logoFallback?: string
    showSocial?: boolean
    /** 隐藏「没有账号？前往注册」头部（手机端 tab 模式由父级承担） */
    hideHeader?: boolean
    /** 是否显示「忘记密码」入口（仅手机端绑定 forgot 事件时才开） */
    showForgot?: boolean
  }>(),
  {
    loading: false,
    allowRegister: true,
    align: 'left',
    formOpacity: '1',
    icon: '',
    iconOk: false,
    logoFallback: '',
    showSocial: false,
    hideHeader: false,
    showForgot: false,
  },
)

const emit = defineEmits<{
  'update:account': [value: string]
  'update:password': [value: string]
  submit: []
  switch: []
  social: [kind: 'qq' | 'wx']
  'icon-error': [event: Event]
  forgot: []
}>()

const textAlign = computed(() => props.align)
const alignItems = computed(() =>
  props.align === 'left' ? 'flex-start' : props.align === 'right' ? 'flex-end' : 'center',
)

/** 生日皮肤下才渲染卡片装饰；其他皮肤登录卡零变化 */
const isBirthday = computed(() => isBirthdaySkin(resolved.value.skin))

/** 节日皮肤（国庆 / 中秋 / 春节）：票券金线 + 印章抬头 + 节日祝福 */
const festiveSkin = computed(() => (isFestiveSkin(resolved.value.skin) ? resolved.value.skin : null))
const festive = computed(() => (festiveSkin.value ? FESTIVE_META[festiveSkin.value] : null))

/** 定稿：生日票券卡（虚线边框 + 两侧半圆缺口 + 生日限定标签） */
const submitLabel = computed(() => (isBirthday.value ? '进入生日派对' : '登录'))
/** 生日卡输入框图标换成礼物 / 钥匙，其余皮肤沿用用户 / 锁 */
const accountIcon = computed(() => (isBirthday.value ? Present : User))
const passwordIcon = computed(() => (isBirthday.value ? Key : Lock))

/** 天气：只在生日皮肤拉取；失败静默（null 时不渲染天气行） */
const weather = ref<WeatherNow | null>(null)
const weatherWish = computed(() => (weather.value ? WEATHER_WISH[weather.value.kind] : null))
const weatherIcon = computed(() => (weather.value ? WEATHER_ICON[weather.value.kind] : ''))

/** 票券底部时钟：年-月-日 时:分:秒.毫秒，每 50ms 刷新一次毫秒位 */
const now = ref(new Date())
let clockTimer: ReturnType<typeof setInterval> | undefined
const pad = (n: number, w = 2) => String(n).padStart(w, '0')
const clockText = computed(() => {
  const d = now.value
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`
  )
})

/* 主题异步解析：首次加载时 App 的 initTheme() 晚于子组件 mounted，
 * 所以不能在 onMounted 里一次性判断 isBirthday —— 用 watch immediate 跟随皮肤变化。 */
watch(
  isBirthday,
  on => {
    if (on) {
      fetchWeatherNow().then(w => { weather.value = w })
      if (!clockTimer) clockTimer = setInterval(() => { now.value = new Date() }, 50)
    } else if (clockTimer) {
      clearInterval(clockTimer)
      clockTimer = undefined
    }
  },
  { immediate: true },
)
onUnmounted(() => {
  if (clockTimer) clearInterval(clockTimer)
})
</script>

<template>
  <!-- 生日皮肤：包裹层自己吸收右侧登录框的 padding，装饰以「票券边缘 → 登录框边缘」
       整段留白为基准居中；因此不能带 w-full/flex utilities，尺寸由 .sso-bday-card 定义 -->
  <div :class="isBirthday ? 'sso-bday-card' : festiveSkin ? 'sso-festive-card relative flex w-full flex-col' : 'relative w-full flex flex-col'">
    <!-- 生日：票券上方的天气祝福（在票券外）。悬停显示定位城市，便于核对温度来源 -->
    <p
      v-if="isBirthday && weatherWish"
      class="sso-bday-weather"
      :title="weather ? `天气定位：${weather.city}（${weather.source === 'geo' ? '设备定位' : weather.source === 'ip' ? 'IP 定位' : '内置兜底'}）` : ''"
    >
      <span class="sso-bday-weather__icon" aria-hidden="true">{{ weatherIcon }}</span>
      <span>{{ weatherWish.up }}</span>
      <span v-if="weather" class="sso-bday-weather__temp">{{ weather.temp }}°C</span>
    </p>
    <!-- 生日：票券左右两侧竖排祝福（在票券外）。外层是水平盒子负责定位，
         竖排放在内层 —— vertical-rl 元素自身解析 cqi 会取块轴尺寸，导致偏移错位 -->
    <span v-if="isBirthday && weatherWish" class="sso-bday-side sso-bday-side--left" aria-hidden="true"><span class="sso-bday-side__text">{{ weatherWish.left }}</span></span>
    <span v-if="isBirthday && weatherWish" class="sso-bday-side sso-bday-side--right" aria-hidden="true"><span class="sso-bday-side__text">{{ weatherWish.right }}</span></span>

    <div :class="isBirthday ? 'sso-bday-ticket' : 'w-full'">
      <HolidayHeader v-if="!hideHeader && festiveSkin" :skin="festiveSkin" :title="title" />
      <header
        v-if="!hideHeader && !festiveSkin"
        class="flex flex-col gap-3"
        :class="isBirthday ? 'sso-bday-header' : 'sm:flex-row sm:items-start sm:justify-between'"
      >
        <!-- 生日：票券抬头 -->
        <template v-if="isBirthday">
          <div class="sso-bday-ticket-head">
            <span class="sso-bday-emoji" aria-hidden="true">🎂</span>
            <h1 class="sso-login-title">{{ title }}</h1>
            <span class="sso-bday-tag">生日限定</span>
          </div>
          <p class="sso-bday-sub">生日快乐 · 今天许个愿</p>
          <hr class="sso-bday-divider" />
        </template>

        <template v-else>
          <div class="min-w-0" :style="{ textAlign }">
            <img
              v-if="iconOk && icon"
              :src="icon"
              alt=""
              class="mb-3 h-9 max-w-[13.75rem] object-contain"
              @error="emit('icon-error', $event)"
            />
            <div
              v-else-if="logoFallback"
              class="mb-3 grid h-9 w-9 place-items-center rounded-[var(--ds-radius-md)] bg-[var(--ds-color-accent)] text-xs font-bold text-[var(--ds-color-bg)]"
            >
              {{ logoFallback }}
            </div>
            <h1 class="sso-login-title">
              {{ title }}
            </h1>
          </div>
          <div v-if="allowRegister" class="shrink-0 text-sm text-[var(--ds-color-text-muted)]">
            没有账号？
            <button
              type="button"
              class="sso-focus-ring cursor-pointer appearance-none rounded-[var(--ds-radius-sm)] border-0 bg-transparent p-0 font-medium text-[var(--ds-color-accent)] hover:underline"
              @click="emit('switch')"
            >
              前往注册
            </button>
          </div>
        </template>
      </header>

      <div class="flex w-full flex-col" :class="isBirthday || festiveSkin ? 'mt-0' : 'mt-7'" :style="{ alignItems }">
      <div class="w-full" :style="{ opacity: formOpacity }">
        <el-form class="sso-login-form" @submit.prevent="emit('submit')">
          <el-form-item>
            <el-input
              :model-value="account"
              :placeholder="accountPlaceholder"
              size="large"
              class="sso-login-field"
              autocomplete="off"
              :prefix-icon="accountIcon"
              @update:model-value="emit('update:account', $event)"
              @keyup.enter="emit('submit')"
            />
          </el-form-item>
          <el-form-item>
            <el-input
              :model-value="password"
              :placeholder="passPlaceholder"
              type="password"
              size="large"
              class="sso-login-field"
              autocomplete="off"
              show-password
              :prefix-icon="passwordIcon"
              @update:model-value="emit('update:password', $event)"
              @keyup.enter="emit('submit')"
            />
          </el-form-item>
          <el-form-item v-if="showForgot">
            <div class="flex w-full justify-end">
              <button
                type="button"
                class="sso-focus-ring cursor-pointer appearance-none rounded-[var(--ds-radius-sm)] border-0 bg-transparent p-0 text-sm font-medium text-[var(--ds-color-accent)] hover:underline"
                @click="emit('forgot')"
              >
                忘记密码
              </button>
            </div>
          </el-form-item>
          <el-button
            class="sso-login-submit sso-login-field mt-1 w-full"
            type="primary"
            size="large"
            native-type="submit"
            :loading="loading"
            @click="emit('submit')"
          >
            {{ submitLabel }}
          </el-button>
          <p v-if="isBirthday" class="sso-bday-wish">🎈 愿你今天被所有祝福包围 🎈</p>
          <div v-if="festive && allowRegister && !hideHeader" class="sso-fest-links">
            <span>没有账号？</span>
            <button type="button" @click="emit('switch')">前往注册</button>
          </div>
          <p v-if="festive" class="sso-fest-wish">{{ festive.wish }}</p>
        </el-form>
      </div>
    </div>
    </div>
    <!-- 生日：票券下方的毫秒时钟（在票券外） -->
    <p v-if="isBirthday" class="sso-bday-clock">{{ clockText }}</p>

    <div v-if="showSocial" class="mt-10 border-t border-[var(--ds-color-border)] pt-5 text-center">
      <p class="text-xs text-[var(--ds-color-text-muted)]">其他方式登录</p>
      <div class="mt-3 flex items-center justify-center gap-3">
        <button
          type="button"
          class="sso-focus-ring cursor-pointer appearance-none rounded-[var(--ds-radius-md)] border-0 bg-transparent p-0"
          aria-label="QQ 登录"
          @click="emit('social', 'qq')"
        >
          <img src="/login/ice/qq.png" alt="" class="h-10 w-10 rounded-[var(--ds-radius-md)]" />
        </button>
        <button
          type="button"
          class="sso-focus-ring cursor-pointer appearance-none rounded-[var(--ds-radius-md)] border-0 bg-transparent p-0"
          aria-label="微信登录"
          @click="emit('social', 'wx')"
        >
          <img src="/login/ice/wx.png" alt="" class="h-10 w-10 rounded-[var(--ds-radius-md)]" />
        </button>
      </div>
    </div>
  </div>
</template>
