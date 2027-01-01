<template>
  <DashCard title="在线用户" :count="rows.length">
    <template #actions>
      <el-button size="small" text @click="emit('refresh')">刷新</el-button>
    </template>
    <el-table :data="rows" stripe size="small" class="onlineTable">
      <el-table-column prop="userId" label="用户ID" width="90" />
      <el-table-column prop="ip" label="IP" min-width="130" show-overflow-tooltip>
        <template #default="{ row }">
          <span class="ipCell">{{ row.ip || '-' }}</span>
        </template>
      </el-table-column>
      <el-table-column label="设备" width="110">
        <template #default="{ row }">
          <span class="deviceCell">
            <el-icon :size="15"><component :is="deviceIcon(row.device)" /></el-icon>
            <span>{{ deviceLabel(row.device) }}</span>
          </span>
        </template>
      </el-table-column>
      <el-table-column label="登录时间" min-width="120">
        <template #default="{ row }">
          <span class="timeCell">
            <span class="timeDate">{{ splitTime(row.loginTime).date }}</span>
            <span class="timeClock">{{ splitTime(row.loginTime).clock }}</span>
          </span>
        </template>
      </el-table-column>
    </el-table>
  </DashCard>
</template>

<script setup lang="ts">
import { Monitor, Iphone, Cellphone } from '@element-plus/icons-vue'
import type { Component } from 'vue'
import DashCard from '@/components/dashboard/DashCard.vue'
import type { AuthSessionRow } from '@/composables/useDashboard'

defineProps<{ rows: AuthSessionRow[]; loading: boolean }>()
const emit = defineEmits<{ (e: 'refresh'): void }>()

const DEVICE_META: Record<string, { label: string; icon: Component }> = {
  web: { label: 'Web', icon: Monitor },
  ios: { label: 'iOS', icon: Iphone },
  android: { label: 'Android', icon: Cellphone },
}
const deviceMeta = (d?: string) => DEVICE_META[(d || '').toLowerCase()] || { label: d || '未知', icon: Monitor }
const deviceIcon = (d?: string) => deviceMeta(d).icon
const deviceLabel = (d?: string) => deviceMeta(d).label

// 接口只给一个时间串，拆成「日期 / 时分」两行显示
const splitTime = (t?: string) => {
  if (!t) return { date: '-', clock: '' }
  const [date, clock = ''] = String(t).split(/[ T]/)
  return { date: date || '-', clock: clock.slice(0, 5) }
}
</script>

<style scoped>
.onlineTable {
  flex: 1;
  min-height: 0;
}
.onlineTable :deep(.el-table__body td) {
  padding: 10px 0;
}
.ipCell {
  font-family: Consolas, Monaco, 'Courier New', monospace;
  font-size: 13px;
  letter-spacing: 0.2px;
}
.deviceCell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--sso-tech-text, var(--el-text-color-primary));
}
.timeCell {
  display: flex;
  flex-direction: column;
  line-height: 1.35;
}
.timeDate {
  font-size: 12px;
  color: var(--sso-tech-text-2, var(--el-text-color-secondary));
}
.timeClock {
  font-size: 13px;
  font-weight: 600;
  color: var(--sso-tech-text, var(--el-text-color-primary));
  font-variant-numeric: tabular-nums;
}
</style>
