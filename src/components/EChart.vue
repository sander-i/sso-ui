<template>
  <div ref="el" :style="{ height, width: '100%' }" />
</template>

<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import * as echarts from 'echarts/core'
import { LineChart, BarChart, CustomChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent, DataZoomComponent, MarkPointComponent, MarkLineComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { resolved } from '@/themes/themeStore'

echarts.use([LineChart, BarChart, CustomChart, GridComponent, TooltipComponent, LegendComponent, DataZoomComponent, MarkPointComponent, MarkLineComponent, CanvasRenderer])

const props = withDefaults(defineProps<{
  option: Record<string, any>
  height?: string
  loading?: boolean
}>(), { height: '320px', loading: false })

const el = ref<HTMLDivElement | null>(null)
let chart: echarts.ECharts | null = null
let ro: ResizeObserver | null = null
let mqRef: MediaQueryList | null = null

// 从图表自身节点解析变量：首页科技风令牌覆盖在容器上，深层节点可直接继承
function cssVar(name: string, fallback: string): string {
  const target = el.value || document.documentElement
  const v = getComputedStyle(target).getPropertyValue(name).trim()
  if (v) return v
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
}

// echarts 不识别 CSS 变量：把 Element Plus 主题色解析成具体色值注入 option
function resolveTheme(option: Record<string, any>): Record<string, any> {
  const color = cssVar('--el-color-primary', '#409eff')
  const success = cssVar('--el-color-success', '#67c23a')
  const warning = cssVar('--el-color-warning', '#e6a23c')
  const danger = cssVar('--el-color-danger', '#f56c6c')
  const info = cssVar('--el-color-info', '#909399')
  const textColor = cssVar('--el-text-color-primary', '#303133')
  const axisColor = cssVar('--el-text-color-secondary', '#909399')
  const borderColor = cssVar('--el-border-color-light', '#e4e7ed')
  const chartFont = parseInt(cssVar('--dash-chart-font', '12'), 10) || 12
  // grid 边距按字号同比放大，避免 2K 下轴标签被裁切；clone 防止反复放大
  const scale = chartFont / 12
  const grid = option.grid
    ? (Array.isArray(option.grid) ? option.grid : [option.grid]).map((g: any) => {
        const copy = { ...g }
        for (const key of ['left', 'right', 'top', 'bottom']) {
          if (typeof copy[key] === 'number') copy[key] = Math.round(copy[key] * scale)
        }
        return copy
      })
    : undefined
  // option 是 props 里的 computed 对象：必须深拷贝轴/图例再注入，
  // 否则注入值会写回原对象，下次渲染时旧字号/旧颜色压过新值（跨档与切主题都会错）
  const cloneAxes = (axes: any) =>
    axes == null ? axes : (Array.isArray(axes) ? axes : [axes]).map((a: any) => a ? { ...a } : a)
  const merged: Record<string, any> = {
    color: [color, success, warning, danger, info],
    textStyle: { color: textColor, fontSize: chartFont },
    ...option,
    ...(option.xAxis != null ? { xAxis: cloneAxes(option.xAxis) } : {}),
    ...(option.yAxis != null ? { yAxis: cloneAxes(option.yAxis) } : {}),
    ...(option.legend != null ? { legend: { ...option.legend } } : {}),
    ...(grid ? { grid: Array.isArray(option.grid) ? grid : grid[0] } : {}),
  }
  const styleAxes = (axes: any) => {
    for (const a of axes || []) {
      if (!a) continue
      a.axisLine = { lineStyle: { color: borderColor }, ...(a.axisLine || {}) }
      a.axisLabel = { color: axisColor, fontSize: chartFont, hideOverlap: true, ...(a.axisLabel || {}) }
      a.splitLine = { lineStyle: { color: borderColor }, ...(a.splitLine || {}) }
    }
  }
  styleAxes(merged.xAxis ? (Array.isArray(merged.xAxis) ? merged.xAxis : [merged.xAxis]) : [])
  styleAxes(merged.yAxis ? (Array.isArray(merged.yAxis) ? merged.yAxis : [merged.yAxis]) : [])
  if (merged.legend) {
    merged.legend.textStyle = { color: textColor, fontSize: chartFont, ...(merged.legend.textStyle || {}) }
  }
  if (merged.tooltip) {
    merged.tooltip.textStyle = { fontSize: chartFont, ...(merged.tooltip.textStyle || {}) }
  }
  return merged
}

function render() {
  if (!chart) return
  chart.setOption(resolveTheme(props.option), { notMerge: true })
}

function onThemeChange() { render(); chart && chart.resize(); }

// 主题变化订阅：themeStore 的 resolved 在 base/skin/tokens 变化时更新。
// 注意：不存在全局 'theme-changed' 事件（历史遗留，无人派发），必须订阅 store。
watch(() => [resolved.value.base, resolved.value.skin], () => {
  // 等一帧，确保 DOM 上的 data-theme/data-skin 与新 CSS 变量已生效
  requestAnimationFrame(onThemeChange)
})

onMounted(() => {
  if (!el.value) return
  chart = echarts.init(el.value)
  render()
  ro = new ResizeObserver(() => chart && chart.resize())
  ro.observe(el.value)
  // 档位切换时 --dash-chart-font 变化，resize 只重排不重读令牌，必须重绘
  const mq = window.matchMedia('(min-width: 2560px)')
  mq.addEventListener('change', onThemeChange)
  mqRef = mq
})

watch(() => props.option, render, { deep: true })

watch(() => props.loading, (v) => {
  if (!chart) return
  if (v) chart.showLoading({ text: '', color: cssVar('--el-color-primary', '#409eff') })
  else chart.hideLoading()
})

onBeforeUnmount(() => {
  ro && ro.disconnect()
  mqRef && mqRef.removeEventListener('change', onThemeChange)
  mqRef = null
  chart && chart.dispose()
  chart = null
})

defineExpose({ chart: () => chart })
</script>
