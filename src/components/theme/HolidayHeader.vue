<script setup lang="ts">
import { computed } from 'vue'
import { FESTIVE_META, type FestiveSkin } from '@/themes/festive'

const props = defineProps<{
  skin: FestiveSkin
  /** 登录 / 注册 */
  title: string
}>()

const meta = computed(() => FESTIVE_META[props.skin])
</script>

<template>
  <header class="sso-fest-header">
    <div class="sso-fest-header__row">
      <span class="sso-fest-seal" :class="{ 'is-gold': meta.sealTone === 'gold' }" aria-hidden="true">
        {{ meta.seal }}
      </span>
      <h1 class="sso-login-title">{{ title }}</h1>
      <span class="sso-fest-tag">{{ meta.tag }}</span>
    </div>
    <p class="sso-fest-sub">{{ meta.sub }}</p>
    <div class="sso-fest-rule" aria-hidden="true"><i /></div>
  </header>
</template>
