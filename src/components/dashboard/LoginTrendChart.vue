<template>
  <DashCard title="登录趋势">
    <EChart :option="option" :loading="loading" height="100%" />
  </DashCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import EChart from '@/components/EChart.vue'
import DashCard from '@/components/dashboard/DashCard.vue'
import type { LoginTrendRow } from '@/request/apis/dashboard'

const props = defineProps<{ rows: LoginTrendRow[]; loading: boolean }>()

const option = computed(() => ({
  tooltip: { trigger: 'axis' },
  legend: { data: ['登录次数', '失败次数'] },
  grid: { left: 40, right: 20, top: 40, bottom: 30 },
  xAxis: { type: 'category', data: props.rows.map(r => r.date) },
  yAxis: { type: 'value', minInterval: 1 },
  series: [
    { name: '登录次数', type: 'line', smooth: true, data: props.rows.map(r => r.loginCount) },
    { name: '失败次数', type: 'line', smooth: true, data: props.rows.map(r => r.loginFailCount) },
  ],
}))
</script>
