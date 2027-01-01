<script setup lang="ts">
/**
 * 401 无权限页。
 *
 * 触发场景：已登录但缺少访问该资源所需的权限（路由守卫 / 后端 403）。
 * 与 404 共用 PageShell，保持与登录页一致的背景与卡片语言。
 */
import { useRouter } from 'vue-router'
import { Lock } from '@element-plus/icons-vue'
import PageShell from '@/components/layout/PageShell.vue'

const router = useRouter()

function goHome(): void {
  router.push('/')
}

function goLogin(): void {
  const current = window.location.pathname + window.location.search
  router.push('/login?redirect=' + encodeURIComponent(current))
}
</script>

<template>
  <PageShell max-width="30rem">
    <section class="flex flex-col items-center gap-5 px-[clamp(1.5rem,5cqi,3rem)] py-[clamp(2rem,6cqi,3.5rem)] text-center">
      <div
        class="flex size-16 items-center justify-center rounded-full bg-[var(--sso-accent-soft)] text-[var(--ds-color-accent)]"
        aria-hidden="true"
      >
        <el-icon :size="30"><Lock /></el-icon>
      </div>

      <div class="flex flex-col gap-2">
        <p class="text-[13px] font-semibold tracking-[0.18em] text-[var(--ds-color-text-muted)]">401</p>
        <h1 class="text-[clamp(1.25rem,4cqi,1.6rem)] font-semibold text-[var(--ds-color-text)]">没有访问权限</h1>
      </div>

      <p class="max-w-[26rem] text-sm leading-relaxed text-[var(--ds-color-text-muted)]">
        当前账号无权访问该页面。如果你认为这是误判，请联系管理员开通对应权限，或切换到有权限的账号重新登录。
      </p>

      <div class="mt-1 flex flex-wrap items-center justify-center gap-3">
        <el-button @click="goHome">返回首页</el-button>
        <el-button type="primary" @click="goLogin">重新登录</el-button>
      </div>
    </section>
  </PageShell>
</template>
