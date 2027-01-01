<script setup lang="ts">
/**
 * 404 页面不存在。
 *
 * 路由守卫在 `to.matched.length === 0` 时重定向到 `/notFound`（`/404` 同样可达）。
 */
import { useRouter } from 'vue-router'
import PageShell from '@/components/layout/PageShell.vue'

const router = useRouter()

function goHome(): void {
  router.push('/')
}

function goBack(): void {
  if (window.history.length > 1) router.back()
  else router.push('/')
}
</script>

<template>
  <PageShell max-width="30rem">
    <section class="flex flex-col items-center gap-5 px-[clamp(1.5rem,5cqi,3rem)] py-[clamp(2rem,6cqi,3.5rem)] text-center">
      <p
        class="bg-gradient-to-br from-[var(--ds-color-accent)] to-[var(--sso-accent-2)] bg-clip-text text-[clamp(3.5rem,14cqi,5rem)] font-bold leading-none tracking-tight text-transparent"
        aria-hidden="true"
      >
        404
      </p>

      <div class="flex flex-col gap-2">
        <h1 class="text-[clamp(1.25rem,4cqi,1.6rem)] font-semibold text-[var(--ds-color-text)]">页面不存在</h1>
        <p class="max-w-[26rem] text-sm leading-relaxed text-[var(--ds-color-text-muted)]">
          你访问的地址可能已被移除、重命名，或链接输入有误。
        </p>
      </div>

      <div class="mt-1 flex flex-wrap items-center justify-center gap-3">
        <el-button @click="goBack">返回上一页</el-button>
        <el-button type="primary" @click="goHome">回到首页</el-button>
      </div>
    </section>
  </PageShell>
</template>
