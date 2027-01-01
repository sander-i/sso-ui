<template>
  <DashCard title="并发会话">
    <EChart v-if="option" :option="option" :loading="loading" height="100%" />
    <el-empty v-else description="当日无会话记录" :image-size="80" />
  </DashCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import dayjs from 'dayjs'
import EChart from '@/components/EChart.vue'
import DashCard from '@/components/dashboard/DashCard.vue'
import type { SessionInterval } from '@/request/apis/dashboard'

const props = defineProps<{ intervals: SessionInterval[]; loading: boolean; date: string; deviceFilter?: string | null }>()

// 与甘特图共用父级的设备筛选：否则筛选后两张图口径不一致
const filtered = computed(() =>
  props.deviceFilter
    ? props.intervals.filter(i => (i.device || 'unknown') === props.deviceFilter)
    : props.intervals,
)

// --gantt-* 定义在 .dashSection 上（CSS Modules 会哈希类名），与甘特图同样的解析方式
const cssVar = (name: string, fb: string) => {
  const section = document.querySelector('[class*="dashSection"]')
  const fromSection = section ? getComputedStyle(section).getPropertyValue(name).trim() : ''
  if (fromSection) return fromSection
  const fromRoot = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return fromRoot || fb
}

// 扫描线：同一时间戳可能既是某些会话的结束又是另一些的开始，
// 先按时间戳聚合净增量，保证每个 x 只产出一个点
function sweep(rows: SessionInterval[]): Array<[number, number]> {
  const deltas = new Map<number, number>()
  for (const it of rows) {
    const s = +dayjs(it.start)
    const e = +dayjs(it.end)
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) continue
    deltas.set(s, (deltas.get(s) || 0) + 1)
    deltas.set(e, (deltas.get(e) || 0) - 1)
  }
  const times = Array.from(deltas.keys()).sort((a, b) => a - b)
  const points: Array<[number, number]> = []
  let count = 0
  for (const t of times) {
    count += deltas.get(t) as number
    points.push([t, count])
  }
  return points
}

// 阶梯函数在 t 时刻的取值
function sampleAt(points: Array<[number, number]>, t: number): number {
  let lo = 0
  let hi = points.length - 1
  let value = 0
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (points[mid][0] <= t) {
      value = points[mid][1]
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return value
}

interface HourBucket {
  hour: number
  peak: number
  /** 该小时内按分钟采样的平均值，仅用于 tooltip */
  avg: number
  /** 峰值出现的时刻 */
  peakAt: number
}

// 按小时聚合：柱高取该小时内的峰值并发（能看到突发负载），
// 平均值为该小时逐分钟采样的算术平均（tooltip 里补充，避免峰值误导）。
// 峰值必须扫描桶内所有原始边界点：短于 1 分钟的尖峰会被逐分钟采样整段跳过
function hourlyBuckets(points: Array<[number, number]>, dayStart: number): HourBucket[] {
  const HOUR = 60 * 60 * 1000
  const MINUTE = 60 * 1000
  const buckets: HourBucket[] = []
  if (!points.length) return buckets
  // 覆盖所有数据点所在的整小时。points 已按时间排序，末点即最晚边界
  const firstT = points[0][0]
  const lastT = points[points.length - 1][0]
  const fromHour = Math.floor((firstT - dayStart) / HOUR)
  const toHour = Math.floor((lastT - dayStart) / HOUR)
  for (let h = Math.max(0, fromHour); h <= Math.min(23, toHour); h++) {
    const start = dayStart + h * HOUR
    const end = start + HOUR
    let peak = 0
    let peakAt = start
    let sum = 0
    // 逐分钟采样求平均，同时把边界点也纳入峰值候选
    for (let m = 0; m < 60; m++) {
      const t = start + m * MINUTE
      const v = sampleAt(points, t)
      if (v > peak) {
        peak = v
        peakAt = t
      }
      sum += v
    }
    for (const [t, v] of points) {
      if (t < start || t > end) continue
      if (v > peak) {
        peak = v
        peakAt = t
      }
    }
    buckets.push({ hour: h, peak, avg: Math.round((sum / 60) * 10) / 10, peakAt })
  }
  return buckets
}

const option = computed(() => {
  const points = sweep(filtered.value)
  if (!points.length) return null
  const dayStart = +dayjs(props.date).startOf('day')
  const buckets = hourlyBuckets(points, dayStart)
  if (!buckets.length) return null

  const hourLabel = (h: number) => String(h).padStart(2, '0') + ':00'
  const peaks = buckets.map(b => b.peak)
  const maxPeak = Math.max(...peaks)
  const avgOfPeaks = Math.round((peaks.reduce((a, b) => a + b, 0) / peaks.length) * 10) / 10
  const peakBucket = buckets.find(b => b.peak === maxPeak)
  const barColor = cssVar('--gantt-active', '#67c23a')

  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (ps: any[]) => {
        const p = ps && ps[0]
        if (!p) return ''
        const b = buckets[p.dataIndex]
        if (!b) return ''
        return `${hourLabel(b.hour)} 时段<br/>`
          + `峰值并发：${b.peak}（${dayjs(b.peakAt).format('HH:mm')}）<br/>`
          + `平均并发：${b.avg}`
      },
    },
    grid: { left: 48, right: 24, top: 36, bottom: 30 },
    xAxis: {
      type: 'category',
      data: buckets.map(b => hourLabel(b.hour)),
      axisLabel: { hideOverlap: true },
    },
    // 顶部留一格余量，否则峰值标注（position: top）会被裁在画布外
    yAxis: { type: 'value', min: 0, max: (v: any) => Math.max(1, Math.ceil(v.max) + 1), minInterval: 1, name: '并发会话' },
    series: [
      {
        name: '峰值并发',
        type: 'bar',
        data: peaks,
        barMaxWidth: 22,
        itemStyle: { color: barColor, borderRadius: [3, 3, 0, 0], opacity: 0.85 },
        markPoint: maxPeak > 0
          ? {
              // 用小圆点锚定峰值柱顶，标签浮在柱子上方；symbolSize:0 会把标签一起隐藏
              symbol: 'circle',
              symbolSize: 6,
              itemStyle: { color: barColor },
              label: {
                show: true,
                formatter: `峰值 ${maxPeak}`,
                position: 'top',
                fontSize: 11,
                color: barColor,
              },
              // category 轴下 coord 用类别名比索引用稳（索引在部分版本会被忽略）
              data: [{
                coord: [hourLabel(peakBucket ? peakBucket.hour : buckets[0].hour), maxPeak],
                value: maxPeak,
              }],
            }
          : undefined,
        markLine: avgOfPeaks > 0
          ? {
              silent: true,
              symbol: 'none',
              lineStyle: { type: 'dashed', opacity: 0.7, color: barColor },
              label: {
                formatter: `日均 ${avgOfPeaks}`,
                // insideStartTop 避免贴右边缘被裁；end 会把文字挤出画布
                position: 'insideStartTop',
                fontSize: 11,
                color: barColor,
              },
              data: [{ yAxis: avgOfPeaks }],
            }
          : undefined,
      },
    ],
  }
})
</script>
