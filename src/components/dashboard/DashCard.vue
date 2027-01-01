<template>
  <el-card shadow="never" class="dash-card">
    <template #header>
      <div class="dash-card-head">
        <div class="dash-card-title">
          <span class="dash-card-bar" aria-hidden="true" />
          <span>{{ title }}</span>
          <span v-if="count != null" class="dash-card-count">（{{ count }}）</span>
        </div>
        <div v-if="$slots.actions" class="dash-card-actions">
          <slot name="actions" />
        </div>
      </div>
    </template>
    <slot />
  </el-card>
</template>

<script setup lang="ts">
/**
 * 首页图表卡片外壳：统一卡片底色、标题条与头部布局。
 * 原先由 `dashboard.module.css` 里的 `.chartCard` / `.chartTitle` 全局类承担，
 * 现改为组件内类，消除 `:global` 依赖。
 */
defineProps<{
  title: string
  /** 标题后追加的计数（如在线用户数），null 表示不显示 */
  count?: number | null
}>()
</script>

<style scoped>
.dash-card {
  border-radius: 12px;
  transition: box-shadow 0.2s, border-color 0.2s;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--sso-tech-panel, var(--card-bg-color));
  border: 1px solid var(--sso-tech-panel-border, var(--border-color));
  box-shadow: var(--sso-tech-shadow, none);
}

.dash-card:hover {
  border-color: var(--sso-tech-panel-hover-border, var(--el-border-color-light));
  box-shadow: var(--sso-tech-shadow-hover, var(--el-box-shadow-light));
}

.dash-card :deep(.el-card__header) {
  padding: var(--dash-card-head-y, 14px) var(--dash-card-head-x, 20px);
  border-bottom: 1px solid var(--sso-tech-panel-border, var(--el-border-color-lighter));
  background: transparent;
}

.dash-card :deep(.el-card__body) {
  padding: 12px var(--dash-card-pad-x, 16px) var(--dash-card-pad-y, 16px);
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.dash-card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.dash-card-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: var(--dash-font-title, 15px);
  font-weight: 600;
  color: var(--sso-tech-text, var(--el-text-color-primary));
}

.dash-card-bar {
  width: 4px;
  height: 16px;
  border-radius: 2px;
  background: var(--sso-tech-accent, var(--el-color-primary));
}

.dash-card-count {
  font-weight: 400;
  color: var(--sso-tech-text-2, var(--el-text-color-secondary));
}

.dash-card-actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
</style>
