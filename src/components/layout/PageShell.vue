<script setup lang="ts">
import { computed, type CSSProperties } from 'vue'

const props = withDefaults(
  defineProps<{
    /** 卡片最大宽度，如 32rem / 48rem */
    maxWidth?: string
    vars?: Record<string, string>
  }>(),
  {
    maxWidth: '32rem',
    vars: () => ({}),
  },
)

const shellStyle = computed<CSSProperties>(() => ({ ...props.vars }))
const cardStyle = computed<CSSProperties>(() => ({ maxWidth: props.maxWidth }))
</script>

<template>
  <div
    class="relative grid sso-viewport-min place-items-center overflow-hidden bg-[var(--ds-color-bg)] p-[clamp(1rem,4vw,3rem)] text-[var(--ds-color-text)]"
    :style="shellStyle"
  >
    <div class="sso-backdrop" aria-hidden="true" />

    <div class="absolute right-[clamp(1rem,4vw,3rem)] top-[clamp(1rem,4vw,3rem)] z-[2]">
      <slot name="theme" />
    </div>

    <main
      class="relative z-[1] w-full overflow-hidden rounded-[var(--ds-radius-xl)] border border-[var(--ds-color-border)] bg-[var(--sso-surface)] shadow-[var(--ds-shadow-md)] backdrop-blur-xl [container-type:inline-size]"
      :style="cardStyle"
    >
      <slot />
    </main>
  </div>
</template>
