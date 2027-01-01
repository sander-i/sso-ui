<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { customization, resolved } from '@/themes/themeStore'

const route = useRoute()
const visible = computed(() => String(route.query.debugTheme ?? '') === '1')
const rows = computed(() => [
  ['policy', resolved.value.policy],
  ['skin', resolved.value.skin],
  ['base', resolved.value.base],
  ['source', resolved.value.source],
  ['tz', resolved.value.tz],
  ['client', customization.value?.clientId || 'default'],
])
</script>

<template>
  <div
    v-if="visible"
    data-testid="theme-debug"
    class="pointer-events-none fixed bottom-3 right-3 z-[2000] rounded-[var(--ds-radius-sm)] border border-[var(--ds-color-border)] bg-[var(--ds-color-surface)] px-3 py-2 font-mono text-[11px] leading-5 text-[var(--ds-color-text)] shadow-[var(--ds-shadow-sm)]"
    aria-live="polite"
  >
    <div v-for="[key, value] in rows" :key="key">
      <span class="text-[var(--ds-color-text-muted)]">{{ key }}</span>
      = {{ value }}
    </div>
  </div>
</template>
