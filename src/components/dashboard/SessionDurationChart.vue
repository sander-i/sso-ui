<template>
  <DashCard title="会话时长">
    <div class="multiples">
      <div class="pane">
        <div class="paneTitle">平均会话时长</div>
        <EChart v-if="durationOption" :option="durationOption" :loading="loading" height="100%" />
      </div>
      <div class="pane">
        <div class="paneTitle">会话总数</div>
        <EChart v-if="countOption" :option="countOption" :loading="loading" height="100%" />
      </div>
    </div>
  </DashCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import dayjs from 'dayjs'
import EChart from '@/components/EChart.vue'
import DashCard from '@/components/dashboard/DashCard.vue'
import type { SessionDurationRow } from '@/request/apis/dashboard'

const props = defineProps<{ rows: SessionDurationRow[]; loading: boolean }>()

const fmtDur = (sec?: number) => {
  if (sec == null) return '-'
  if (sec < 60) return sec + ' 秒'
  const m = Math.floor(sec / 60)
  const s = Math.round(sec % 60)
  return s ? `${m} 分 ${s} 秒` : `${m} 分`
}

const dates = computed(() => props.rows.map(r => dayjs(r.date).format('MM-DD')))

// 小倍数图：时长与次数量纲差两个数量级，双 y 轴会让两条线的交叉点失去意义，
// 因此拆成上下两张共享 x 轴的小图，各自独立刻度
const durationOption = computed(() => {
  if (!props.rows.length) return null
  return {
    tooltip: {
      trigger: 'axis',
      formatter: (ps: any[]) => {
        const p = ps && ps[0]
        if (!p) return ''
        return `${p.axisValueLabel ?? p.name}<br/>${p.marker}平均时长：${fmtDur(p.value)}`
      },
    },
    grid: { left: 56, right: 20, top: 16, bottom: 4 },
    xAxis: {
      type: 'category',
      data: dates.value,
      axisLabel: { show: false },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      // 秒级刻度过密，统一换算成分钟显示
      axisLabel: { formatter: (v: number) => Math.round(v / 60 * 10) / 10 + '分' },
      splitNumber: 3,
    },
    series: [
      {
        name: '平均会话时长',
        type: 'line',
        smooth: true,
        showSymbol: false,
        data: props.rows.map(r => r.avgSessionSeconds),
        areaStyle: { opacity: 0.12 },
        lineStyle: { width: 2 },
      },
    ],
  }
})

const countOption = computed(() => {
  if (!props.rows.length) return null
  return {
    tooltip: {
      trigger: 'axis',
      formatter: (ps: any[]) => {
        const p = ps && ps[0]
        if (!p) return ''
        return `${p.axisValueLabel ?? p.name}<br/>${p.marker}会话总数：${p.value} 次`
      },
    },
    grid: { left: 56, right: 20, top: 12, bottom: 34 },
    xAxis: {
      type: 'category',
      data: dates.value,
      axisLabel: { rotate: 45, hideOverlap: true },
    },
    yAxis: { type: 'value', minInterval: 1, splitNumber: 3 },
    series: [
      {
        name: '会话总数',
        type: 'bar',
        data: props.rows.map(r => r.sessionCount),
        barMaxWidth: 14,
        itemStyle: { borderRadius: [3, 3, 0, 0] },
      },
    ],
  }
})
</script>

<style scoped>
.multiples {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.pane {
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.paneTitle {
  flex: 0 0 auto;
  font-size: 12px;
  color: var(--sso-tech-text-2, var(--el-text-color-secondary));
  padding: 2px 0 0 4px;
}
.pane :deep(> div:last-child) {
  flex: 1;
  min-height: 0;
}
</style>
