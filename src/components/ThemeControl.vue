<script setup lang="ts">
import { computed, ref } from 'vue'
import { Moon, Sunny } from '@element-plus/icons-vue'
import {
  capabilities,
  pref,
  resolved,
  setBase,
  setMode,
  setSkin,
} from '@/themes/themeStore'
import { SKIN_META, type Base, type Skin, type SkinGroup } from '@/themes/holidays'

const open = ref(false)

/** 皮肤入口直接来自 SKIN_META：新增皮肤只需注册元数据，按 group 分到「节日皮肤」或「特定皮肤」 */
const SKINS: Array<{ value: Exclude<Skin, 'default'>; label: string; group: SkinGroup }> = (
  Object.keys(SKIN_META) as Array<Exclude<Skin, 'default'>>
).map(k => ({ value: k, label: SKIN_META[k].label, group: SKIN_META[k].group }))
const HOLIDAY_SKINS = SKINS.filter(s => s.group === 'holiday')
const SPECIAL_SKINS = SKINS.filter(s => s.group === 'special')

const caps = capabilities
const locked = computed(() => !caps.value.canPickTheme)
const holidayLocked = computed(() => !caps.value.holidayAllowed)
const autoLocked = computed(() => !caps.value.canAuto)
const isAuto = computed(() => pref.value.mode === 'auto' && caps.value.canAuto)
const supportsBase = computed(() => {
  if (pref.value.mode !== 'manual') return false
  const skin = pref.value.skin
  return skin !== 'default' && SKIN_META[skin].supportsBase
})

const currentLabel = computed(() => {
  const res = resolved.value
  if (res.policy === 'fixed') {
    const baseText = res.base === 'dark' ? '深色' : '浅色'
    const skinText = res.skin === 'default' ? '' : skinLabel(res.skin)
    return skinText ? `${skinText}·${baseText}` : baseText
  }
  if (isAuto.value) return '自动'
  if (res.source === 'client-holiday') return res.skin === 'brand' ? '平台节日' : skinLabel(res.skin)
  const skin = pref.value.skin
  if (skin === 'default') return pref.value.base === 'dark' ? '深色' : '浅色'
  return `${SKIN_META[skin as Exclude<Skin, 'default'>].label}·${pref.value.base === 'dark' ? '深色' : '浅色'}`
})

function skinLabel(skin: string): string {
  if (skin === 'brand') return '平台皮肤'
  return skin in SKIN_META ? SKIN_META[skin as Exclude<Skin, 'default'>].label : skin
}

function chooseAuto(): void {
  setMode('auto')
  open.value = false
}

function chooseBase(base: Base): void {
  setSkin('default', base)
  open.value = false
}

function chooseSkin(skin: Skin): void {
  setSkin(skin)
  open.value = false
}

function chooseVariant(base: Base): void {
  setBase(base)
  open.value = false
}

function choiceClass(active: boolean): string {
  const base =
    'sso-focus-ring inline-flex h-8 appearance-none items-center justify-center rounded-[var(--ds-radius-sm)] border px-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50'
  return active
    ? `${base} border-transparent bg-[var(--ds-color-accent)] text-[var(--ds-color-bg)]`
    : `${base} border-[var(--ds-color-border)] bg-transparent text-[var(--ds-color-text-muted)] hover:border-[var(--ds-color-border-strong)] hover:text-[var(--ds-color-text)]`
}
</script>

<template>
  <el-popover
    v-model:visible="open"
    trigger="click"
    placement="bottom-end"
    :width="288"
    popper-class="sso-theme-popover"
  >
    <template #reference>
      <button
        type="button"
        class="sso-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--ds-color-border)] bg-[var(--sso-surface)] px-3 text-sm text-[var(--ds-color-text)] shadow-[var(--ds-shadow-sm)] disabled:cursor-not-allowed disabled:opacity-60"
        :aria-label="'主题设置：' + currentLabel"
        :aria-expanded="open"
        :disabled="locked"
        :title="locked ? '该平台已固定主题' : '主题设置'"
      >
        <el-icon>
          <Sunny v-if="resolved.base === 'light'" />
          <Moon v-else />
        </el-icon>
        <span class="hidden sm:inline">{{ currentLabel }}</span>
      </button>
    </template>

    <div class="p-3" role="dialog" aria-label="主题设置">
      <p class="mb-2 text-xs font-medium text-[var(--ds-color-text-muted)]">主题</p>
      <div class="grid grid-cols-3 gap-1.5" role="group" aria-label="主题模式">
        <button
          type="button"
          :class="choiceClass(isAuto)"
          :aria-pressed="isAuto"
          :disabled="locked || autoLocked"
          :title="autoLocked ? '该平台已关闭自动切换' : ''"
          @click="chooseAuto"
        >
          自动
        </button>
        <button
          v-for="base in caps.allowed"
          :key="base"
          type="button"
          :class="choiceClass(!isAuto && pref.skin === 'default' && pref.base === base)"
          :aria-pressed="!isAuto && pref.skin === 'default' && pref.base === base"
          :disabled="locked"
          @click="chooseBase(base)"
        >
          {{ base === 'light' ? '浅色' : '深色' }}
        </button>
      </div>

      <template v-if="!holidayLocked">
        <p class="mb-2 mt-4 text-xs font-medium text-[var(--ds-color-text-muted)]">节日皮肤</p>
        <div class="grid grid-cols-3 gap-1.5" role="group" aria-label="节日皮肤">
          <button
            v-for="item in HOLIDAY_SKINS"
            :key="item.value"
            type="button"
            :class="choiceClass(!isAuto && pref.skin === item.value)"
            :aria-pressed="!isAuto && pref.skin === item.value"
            :disabled="locked"
            @click="chooseSkin(item.value)"
          >
            {{ item.label }}
          </button>
        </div>
      </template>

      <!-- 特定皮肤：非节日，不参与节日自动切换，也不受平台「节日皮肤」开关影响 -->
      <template v-if="SPECIAL_SKINS.length">
        <p class="mb-2 mt-4 text-xs font-medium text-[var(--ds-color-text-muted)]">特定皮肤</p>
        <div class="grid grid-cols-3 gap-1.5" role="group" aria-label="特定皮肤">
          <button
            v-for="item in SPECIAL_SKINS"
            :key="item.value"
            type="button"
            :class="choiceClass(!isAuto && pref.skin === item.value)"
            :aria-pressed="!isAuto && pref.skin === item.value"
            :disabled="locked"
            @click="chooseSkin(item.value)"
          >
            {{ item.label }}
          </button>
        </div>
      </template>

      <div v-if="supportsBase" class="mt-3 flex items-center justify-between gap-3">
        <span class="text-xs text-[var(--ds-color-text-muted)]">昼夜</span>
        <div class="inline-flex gap-1.5" role="group" aria-label="昼夜底色">
          <button
            type="button"
            :class="choiceClass(pref.base === 'light')"
            :aria-pressed="pref.base === 'light'"
            :disabled="locked"
            @click="chooseVariant('light')"
          >
            日
          </button>
          <button
            type="button"
            :class="choiceClass(pref.base === 'dark')"
            :aria-pressed="pref.base === 'dark'"
            :disabled="locked"
            @click="chooseVariant('dark')"
          >
            夜
          </button>
        </div>
      </div>

      <p v-if="locked" class="mt-2 text-xs text-[var(--ds-color-text-muted)]">该平台已固定主题</p>
      <p v-else-if="autoLocked" class="mt-2 text-xs text-[var(--ds-color-text-muted)]">该平台已关闭自动切换</p>
    </div>
  </el-popover>
</template>
