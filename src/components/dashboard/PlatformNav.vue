<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Monitor, Platform, TopRight } from '@element-plus/icons-vue'
import type { PlatformNavItem } from '@/request/apis/dashboard'

const props = defineProps<{ items: PlatformNavItem[]; loading?: boolean }>()

// 首次加载时也要渲染卡片，否则用户看不到 loading 态；
// 加载结束后即使结果为空也保留卡片，否则「暂无可访问平台」永远看不到
const loaded = ref(false)
watch(
  () => props.loading,
  (now, prev) => {
    if (prev && !now) loaded.value = true
  },
)
const showCard = computed(() => (props.items || []).length > 0 || !!props.loading || loaded.value)

// 走平台自身 sso-client 登录入口：由它生成 state/nonce 并补齐 redirect_uri。
// 直连 /oauth/authorize 会因缺参 400，公共客户端还会被 PKCE 拦下。
function go(item: PlatformNavItem) {
  if (!item.entryUrl) return
  // entryUrl 来自后端响应：只放行 http(s)，避免 javascript: / data: 被当作可信入口打开
  let safe = ''
  try {
    const url = new URL(item.entryUrl, window.location.origin)
    if (url.protocol === 'http:' || url.protocol === 'https:') safe = url.toString()
  } catch {
    safe = ''
  }
  if (!safe) return
  window.open(safe, '_blank', 'noopener,noreferrer')
}
</script>

<template>
  <el-card v-if="showCard" shadow="never" class="navCard">
    <template #header>
      <div class="navHeader">
        <el-icon class="navHeaderIcon"><Platform /></el-icon>
        <span class="navHeaderText">平台导航</span>
        <span class="navCount">{{ items.length }}</span>
      </div>
    </template>
    <div v-loading="loading" class="navList">
      <button
        v-for="item in items"
        :key="item.id"
        type="button"
        class="navItem"
        :class="{ 'is-disabled': !item.entryUrl }"
        :disabled="!item.entryUrl"
        :title="item.entryUrl ? '在新标签页打开 ' + item.name : item.name + ' 尚未接入 SSO'"
        @click="go(item)"
      >
        <span class="navIcon"><el-icon><Monitor /></el-icon></span>
        <span class="navMeta">
          <span class="navName">{{ item.name }}</span>
          <span class="navCode">{{ item.code }}</span>
        </span>
        <el-icon v-if="item.entryUrl" class="navArrow"><TopRight /></el-icon>
        <el-tag v-else size="small" type="info" class="navTag">未接入</el-tag>
      </button>
      <el-empty v-if="!loading && !items.length" description="暂无可访问平台" :image-size="60" />
    </div>
  </el-card>
</template>

<style scoped>
.navHeader {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.navHeaderIcon {
  color: var(--sso-tech-accent);
}

.navHeaderText {
  letter-spacing: 0.3px;
}

.navCount {
  margin-left: 2px;
  padding: 0 8px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  color: var(--sso-tech-accent);
  background: var(--sso-tech-fill);
  border: 1px solid var(--sso-tech-panel-border);
}

.navList {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(196px, 1fr));
  gap: 12px;
  min-height: 40px;
}

.navItem {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-width: 0;
  padding: 12px 14px;
  text-align: left;
  cursor: pointer;
  border-radius: 12px;
  border: 1px solid var(--sso-tech-panel-border);
  background: var(--sso-tech-fill);
  color: var(--sso-tech-text);
  font: inherit;
  transition: transform 0.18s ease, border-color 0.18s ease,
    background-color 0.18s ease, box-shadow 0.18s ease;
}

.navItem::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
  border-radius: 12px 0 0 12px;
  background: linear-gradient(180deg, var(--sso-tech-accent), var(--sso-tech-accent-2));
  opacity: 0;
  transition: opacity 0.18s ease;
}

.navItem:hover:not(.is-disabled),
.navItem:focus-visible:not(.is-disabled) {
  transform: translateY(-2px);
  background: var(--sso-tech-panel-solid);
  border-color: var(--sso-tech-panel-hover-border);
  box-shadow: var(--sso-tech-shadow-hover);
  outline: none;
}

.navItem:hover:not(.is-disabled)::before,
.navItem:focus-visible:not(.is-disabled)::before {
  opacity: 1;
}

.navIcon {
  flex: 0 0 auto;
  width: 34px;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  font-size: 18px;
  color: var(--sso-tech-accent);
  background: var(--sso-tech-panel-solid);
  border: 1px solid var(--sso-tech-panel-border);
  box-shadow: inset 0 0 12px var(--sso-tech-glow-1);
}

.navMeta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.navName {
  font-size: 14px;
  font-weight: 600;
  color: inherit;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.navCode {
  font-size: 12px;
  color: var(--sso-tech-text-2);
  font-family: Consolas, Monaco, monospace;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.navArrow {
  flex: 0 0 auto;
  font-size: 14px;
  color: var(--sso-tech-text-2);
  opacity: 0.6;
  transition: transform 0.18s ease, opacity 0.18s ease, color 0.18s ease;
}

.navItem:hover:not(.is-disabled) .navArrow,
.navItem:focus-visible:not(.is-disabled) .navArrow {
  opacity: 1;
  color: var(--sso-tech-accent);
  transform: translate(2px, -2px);
}

.navTag {
  flex: 0 0 auto;
}

.navItem.is-disabled {
  cursor: not-allowed;
  color: var(--el-text-color-disabled);
  border-color: var(--sso-tech-panel-border);
  background: var(--sso-tech-fill);
  opacity: 0.72;
}

.navItem.is-disabled .navIcon {
  color: var(--el-text-color-disabled);
  box-shadow: none;
}
</style>
