<template>
  <span v-if="pts.length" class="sparkline" :style="boxStyle">
    <!-- preserveAspectRatio="none"：viewBox 直接铺满容器，避免等比缩放后左右留白 -->
    <svg
      :viewBox="`0 0 ${w} ${h}`"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path :d="areaPath" fill="currentColor" fill-opacity="0.15" />
      <polyline
        :points="linePoints"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linejoin="round"
        stroke-linecap="round"
        vector-effect="non-scaling-stroke"
      />
    </svg>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  values: number[]
  tone?: string
  width?: number
  height?: number
}>(), {
  tone: 'currentColor',
  width: 88,
  height: 28,
})

const PAD = 1

const w = computed(() => Math.max(2, props.width))
const h = computed(() => Math.max(2, props.height))

const boxStyle = computed(() => ({
  width: `${w.value}px`,
  height: `${h.value}px`,
  color: props.tone,
}))

const pts = computed(() => {
  const vals = (props.values || []).filter(v => typeof v === 'number' && Number.isFinite(v))
  if (!vals.length) return []
  const innerW = w.value - PAD * 2
  const innerH = h.value - PAD * 2
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const span = max - min
  // 单值或全等值没有纵向变化，画满宽的中线，避免除以 0 得到 NaN
  if (vals.length === 1 || span === 0) {
    const y = h.value / 2
    return [{ x: PAD, y }, { x: w.value - PAD, y }]
  }
  return vals.map((v, i) => ({
    x: PAD + (innerW * i) / (vals.length - 1),
    y: PAD + innerH * (1 - (v - min) / span),
  }))
})

const r2 = (n: number) => Math.round(n * 100) / 100

const linePoints = computed(() => pts.value.map(p => `${r2(p.x)},${r2(p.y)}`).join(' '))

const areaPath = computed(() => {
  const p = pts.value
  if (!p.length) return ''
  const base = h.value
  const head = `M${r2(p[0].x)},${base} L${r2(p[0].x)},${r2(p[0].y)}`
  const tail = `L${r2(p[p.length - 1].x)},${base} Z`
  return `${head} ${p.slice(1).map(q => `L${r2(q.x)},${r2(q.y)}`).join(' ')} ${tail}`
})
</script>

<style scoped>
.sparkline {
  display: inline-block;
  max-width: 100%;
  line-height: 0;
}
.sparkline svg {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
