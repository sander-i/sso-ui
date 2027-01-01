<template>
  <DashCard title="用户增长">
    <EChart :option="option" :loading="loading" height="100%" />
  </DashCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import EChart from '@/components/EChart.vue'
import DashCard from '@/components/dashboard/DashCard.vue'
import type { UserGrowthRow } from '@/request/apis/dashboard'

const props = defineProps<{ rows: UserGrowthRow[]; loading: boolean }>()

const option = computed(() => ({
  tooltip: { trigger: 'axis' },
  legend: { data: ['新增用户', '活跃用户'] },
  grid: { left: 40, right: 20, top: 40, bottom: 30 },
  xAxis: { type: 'category', data: props.rows.map(r => r.date) },
  yAxis: { type: 'value', minInterval: 1 },
  series: [
    { name: '新增用户', type: 'bar', data: props.rows.map(r => r.newUsers), barMaxWidth: 24 },
    { name: '活跃用户', type: 'line', smooth: true, areaStyle: {}, data: props.rows.map(r => r.activeUsers) },
  ],
}))
</script>
