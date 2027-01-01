<template>
  <DashCard title="会话甘特图">
    <template #actions>
      <el-select v-model="deviceFilter" placeholder="全部设备" clearable size="small" style="width: 120px">
        <el-option v-for="d in devices" :key="d" :label="d" :value="d" />
      </el-select>
      <el-date-picker
        v-model="dateValue"
        type="date"
        value-format="YYYY-MM-DD"
        :disabled-date="disableFuture"
        size="small"
        style="width: 140px"
      />
    </template>
    <EChart v-if="option" :option="option" :loading="loading" height="100%" />
    <el-empty v-else description="当日无会话记录" :image-size="80" />
  </DashCard>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import dayjs from 'dayjs'
import * as echarts from 'echarts/core'
import EChart from '@/components/EChart.vue'
import DashCard from '@/components/dashboard/DashCard.vue'
import type { SessionInterval } from '@/request/apis/dashboard'

const props = defineProps<{ intervals: SessionInterval[]; loading: boolean; date: string; deviceFilter?: string | null }>()
const emit = defineEmits<{
  (e: 'date-change', date: string): void
  (e: 'update:deviceFilter', value: string | null): void
}>()

const dateValue = ref(props.date)
// 设备筛选由父级持有：并发曲线也要跟随同一筛选，否则两张图对不上
const deviceFilter = computed({
  get: () => props.deviceFilter ?? null,
  set: (v: string | null) => emit('update:deviceFilter', v),
})
// 上一次由用户主动选择的值。用来区分「用户重新选了同一日期」与
// 「父级把 props.date 同步回来」，否则 A→B→A 的最终选择会被静默吞掉
let lastPicked = props.date

const disableFuture = (d: Date) => dayjs(d).isAfter(dayjs(), 'day')

// 监听 v-model 而非 @change：Element Plus 的 date-picker 在面板点选时
// 只更新 model 值，@change 不一定派发（实测切日期后图表不刷新）
watch(dateValue, (v) => {
  if (!v || v === lastPicked) return
  lastPicked = v
  emit('date-change', v)
})

// 父级把 date 改回来时（刷新后），同步控件显示
watch(() => props.date, (v) => {
  if (v && v !== dateValue.value) {
    dateValue.value = v
    lastPicked = v
  }
})

const filtered = computed(() =>
  deviceFilter.value
    ? props.intervals.filter(i => (i.device || 'unknown') === deviceFilter.value)
    : props.intervals,
)

const devices = computed(() =>
  Array.from(new Set(props.intervals.map(i => i.device || 'unknown'))),
)

// echarts 不解析 CSS 变量，渲染前解析为具体色值。
// --gantt-* 定义在 .dashSection 上（不是 :root）。该 class 会被 CSS Modules
// 哈希成 home-module__dashSection__xxx，必须用属性包含选择器，否则永远匹配不到
const cssVar = (name: string, fb: string) => {
  const section = document.querySelector('[class*="dashSection"]')
  const fromSection = section ? getComputedStyle(section).getPropertyValue(name).trim() : ''
  if (fromSection) return fromSection
  const fromRoot = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return fromRoot || fb
}
const statusColors = (): Record<string, string> => ({
  active: cssVar('--gantt-active', '#67c23a'),
  logout: cssVar('--gantt-logout', '#909399'),
  expired: cssVar('--gantt-expired', '#e6a23c'),
})

// 用户按最早登录排序；y 轴为用户，x 轴为当日时间轴
const option = computed(() => {
  const rows = filtered.value
  if (!rows.length) return null
  const byUser = new Map<number, SessionInterval[]>()
  for (const it of rows) {
    const list = byUser.get(it.userId) || []
    list.push(it)
    byUser.set(it.userId, list)
  }
  const users = Array.from(byUser.entries())
    .map(([uid, list]) => ({ uid, list, first: Math.min(...list.map(i => +dayjs(i.start))) }))
    .sort((a, b) => a.first - b.first)
  const dayStart = +dayjs(props.date).startOf('day')

  // x 轴自适应：只显示有会话的时间段，按 10 分钟取整并各留 5 分钟边距；
  // 最小跨度 30 分钟，避免单条短会话被拉成满屏。
  // 用户量在几十以内时，10 分钟粒度能让会话块明显变宽、更易辨认
  const starts = rows.map(i => +dayjs(i.start))
  const ends = rows.map(i => +dayjs(i.end))
  const SNAP = 10 * 60 * 1000
  const PAD = 5 * 60 * 1000
  const snapFloor = (t: number) => Math.floor((t - dayStart) / SNAP) * SNAP + dayStart
  const snapCeil = (t: number) => Math.ceil((t - dayStart) / SNAP) * SNAP + dayStart
  let axisMin = snapFloor(Math.min(...starts)) - PAD
  let axisMax = snapCeil(Math.max(...ends)) + PAD
  const MIN_SPAN = 30 * 60 * 1000
  if (axisMax - axisMin < MIN_SPAN) {
    const mid = (axisMin + axisMax) / 2
    axisMin = mid - MIN_SPAN / 2
    axisMax = mid + MIN_SPAN / 2
  }
  const dayEnd = dayStart + 24 * 60 * 60 * 1000 - 1
  axisMin = Math.max(dayStart, axisMin)
  axisMax = Math.min(dayEnd, axisMax)
  // 数据整体落在所选日期之外时（跨天会话、后端错位），上面的独立 clamp 会让
  // axisMin > axisMax，echarts 会把轴反转成空图；此处回退到全天
  if (!Number.isFinite(axisMin) || !Number.isFinite(axisMax) || axisMax <= axisMin) {
    axisMin = dayStart
    axisMax = dayEnd
  }

  // 泳道视图：每个用户一条贯穿全天的轨道底线，会话块贴在轨道上方；
  // 同一用户重叠的会话纵向堆叠（lane 0/1/2…），避免互相遮挡
  const statusMeta: Array<{ key: string; name: string }> = [
    { key: 'active', name: '在线' },
    { key: 'logout', name: '已登出' },
    { key: 'expired', name: '已过期' },
  ]
  const LANE_MAX = 3
  const laneOf = (list: SessionInterval[]): SessionInterval[][] => {
    // 按开始时间贪心分配到最早可用的 lane
    const lanes: SessionInterval[][] = []
    const sorted = [...list].sort((a, b) => +dayjs(a.start) - +dayjs(b.start))
    for (const it of sorted) {
      const s = +dayjs(it.start)
      let placed = false
      for (let i = 0; i < lanes.length && i < LANE_MAX; i++) {
        const lane = lanes[i]
        const lastEnd = +dayjs(lane[lane.length - 1].end)
        if (s >= lastEnd) {
          lane.push(it)
          placed = true
          break
        }
      }
      if (!placed && lanes.length < LANE_MAX) lanes.push([it])
      else if (!placed) lanes[LANE_MAX - 1].push(it)
    }
    return lanes
  }

  const byStatus: Record<string, any[]> = { active: [], logout: [], expired: [] }
  users.forEach((u, rowIdx) => {
    const lanes = laneOf(u.list)
    lanes.forEach((lane, laneIdx) => {
      for (const it of lane) {
        const status = byStatus[it.status] ? it.status : 'logout'
        byStatus[status].push({
          value: [rowIdx, +dayjs(it.start), +dayjs(it.end), status, laneIdx],
          userId: it.userId,
          device: it.device || 'unknown',
          ip: it.ip || '-',
        })
      }
    })
  })

  const fmtTime = (n: number) => dayjs(n).format('HH:mm:ss')
  const colors = statusColors()
  // 轨道底线：单独一条 series，在每行底部画一条横贯全轴的细线。
  // 不依赖 yAxis.splitLine —— EChart.resolveTheme 会重写 splitLine 的 lineStyle
  const trackSeries = {
    name: '__track',
    type: 'custom',
    silent: true,
    z: 0,
    renderItem: (params: any, api: any) => {
      const rowIdx = api.value(0)
      const y = api.coord([0, rowIdx])[1] + api.size([0, 1])[1] * 0.18
      const { x, width } = params.coordSys
      return {
        type: 'line',
        shape: { x1: x, y1: y, x2: x + width, y2: y },
        style: { stroke: colors.logout, lineWidth: 1, opacity: 0.28 },
      }
    },
    encode: { x: 0, y: 0 },
    data: users.map((u, i) => ({ value: [i] })),
  }
  const renderItem = (params: any, api: any) => {
    const rowIdx = api.value(0)
    const laneIdx = api.value(4) || 0
    const start = api.coord([api.value(1), rowIdx])
    const end = api.coord([api.value(2), rowIdx])
    const rowH = api.size([0, 1])[1]
    // 轨道底线在行底部 40% 处，会话块在其上方堆叠
    const trackY = start[1] + rowH * 0.18
    const laneH = Math.min(Math.max(rowH * 0.22, 3), 9)
    const blockH = laneH
    const blockY = trackY - (laneIdx + 1) * (laneH + 1.5)
    const rect = {
      x: start[0],
      y: blockY,
      width: Math.max(end[0] - start[0], 2),
      height: blockH,
    }
    const clipped = echarts.graphic.clipRectByRect(rect, {
      x: params.coordSys.x,
      y: params.coordSys.y,
      width: params.coordSys.width,
      height: params.coordSys.height,
    })
    if (!clipped) return
    const status = api.value(3)
    const base = colors[status] || colors.logout
    return {
      type: 'rect',
      shape: { ...clipped, r: Math.min(blockH / 2, 3) },
      style: { fill: base, opacity: 0.95 },
    }
  }

  return {
    tooltip: {
      formatter: (p: any) => {
        if (!p.data) return ''
        const [, s, e] = p.value
        const dur = Math.max(0, Math.round((e - s) / 1000))
        return '用户 ' + p.data.userId + '<br/>' + p.data.device + ' · ' + p.data.ip
          + '<br/>' + fmtTime(s) + ' → ' + fmtTime(e) + '（' + dur + 's）'
      },
    },
    legend: { data: statusMeta.map(s => s.name), top: 0, icon: 'roundRect' },
    grid: { left: 90, right: 70, top: 40, bottom: 30 },
    xAxis: {
      type: 'time',
      min: axisMin,
      max: axisMax,
      axisLabel: { formatter: (v: number) => dayjs(v).format('HH:mm') },
      splitLine: { show: true, lineStyle: { type: 'dashed', opacity: 0.35 } },
    },
    yAxis: {
      type: 'category',
      data: users.map(u => '用户 ' + u.uid),
      inverse: true,
      // 轨道底线：让每个用户有一条横贯全天的细线，视觉上是「泳道」
      axisLine: { show: true },
      splitLine: { show: true, lineStyle: { type: 'solid', opacity: 0.18 } },
    },
    dataZoom: [{ type: 'slider', yAxisIndex: 0, right: 8, width: 16, startValue: 0, endValue: Math.min(users.length, 15) }],
    series: [
      trackSeries,
      ...statusMeta.map(s => ({
        name: s.name,
        type: 'custom',
        renderItem,
        encode: { x: [1, 2], y: 0 },
        itemStyle: { color: colors[s.key] },
        data: byStatus[s.key],
      })),
    ],
  }
})
</script>

