<template>
  <div class="tiles">
    <template v-for="c in cards" :key="c.key">
      <el-card v-if="loading" shadow="never" class="tile">
        <el-skeleton :rows="3" animated />
      </el-card>
      <el-card v-else shadow="hover" class="tile">
        <div class="cardHead">
          <div class="tileIcon" :style="{ background: c.toneBg, color: c.toneColor }">
            <el-icon :size="22"><component :is="c.icon" /></el-icon>
          </div>
          <span class="label">{{ c.label }}</span>
        </div>

        <div class="valueRow">
          <span class="value">{{ c.value }}</span>
          <span v-if="c.delta != null" class="delta" :class="c.delta >= 0 ? 'up' : 'down'">
            <el-icon :size="12"><component :is="c.delta >= 0 ? CaretTop : CaretBottom" /></el-icon>
            {{ Math.abs(c.delta) }}%
          </span>
        </div>

        <div class="footRow">
          <span v-if="c.sub" class="sub">{{ c.sub.label }} <b>{{ c.sub.value }}</b></span>
          <span class="sparkSlot">
            <Sparkline v-if="c.spark?.length" :values="c.spark" :tone="c.toneColor" :height="24" />
          </span>
        </div>
      </el-card>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, type Component } from 'vue'
import { User, CircleCheck, Monitor, Timer, CaretTop, CaretBottom } from '@element-plus/icons-vue'
import type { DashboardOverview, LoginTrendRow, UserGrowthRow, SessionDurationRow } from '@/request/apis/dashboard'
import Sparkline from './Sparkline.vue'

interface Trends {
  loginTrend?: LoginTrendRow[]
  userGrowth?: UserGrowthRow[]
  sessionDuration?: SessionDurationRow[]
}

const props = defineProps<{ data: DashboardOverview | null; loading: boolean; trends?: Trends | null }>()

const fmt = (v?: number) => (v == null ? '-' : String(v))
const sec = (v?: number) => (v == null ? '-' : Math.round(v / 60) + ' 分')

interface Sub {
  label: string
  value: string
}

interface Card {
  key: string
  label: string
  value: string
  icon: Component
  tone: string
  toneColor: string
  toneBg: string
  spark?: number[]
  sub?: Sub
  /** 环比：当日 vs 前一日，单位 %；数据不足时为 null */
  delta?: number | null
}

const TONES: Record<string, { c: string; bg: string }> = {
  primary: { c: 'var(--el-color-primary)', bg: 'var(--el-color-primary-light-9)' },
  success: { c: 'var(--el-color-success)', bg: 'var(--el-color-success-light-9)' },
  warning: { c: 'var(--el-color-warning)', bg: 'var(--el-color-warning-light-9)' },
  danger: { c: 'var(--el-color-danger)', bg: 'var(--el-color-danger-light-9)' },
  info: { c: 'var(--el-color-info)', bg: 'var(--el-color-info-light-9)' },
}

// 环比：最后一天相对前一天的变化百分比；前一日为 0 或缺失时不给（避免除零和无意义的大数字）
const pctDelta = (series?: number[]): number | null => {
  if (!series || series.length < 2) return null
  const cur = series[series.length - 1]
  const prev = series[series.length - 2]
  if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev === 0) return null
  return Math.round(((cur - prev) / Math.abs(prev)) * 100)
}

const cards = computed<Card[]>(() => {
  const ug = props.trends?.userGrowth ?? []
  const lt = props.trends?.loginTrend ?? []
  const sd = props.trends?.sessionDuration ?? []
  const activeSeries = ug.map(r => r.activeUsers)
  const newSeries = ug.map(r => r.newUsers)
  const loginSeries = lt.map(r => r.loginCount)
  const failSeries = lt.map(r => r.loginFailCount)
  const durSeries = sd.map(r => r.avgSessionSeconds)

  const raw: Array<Omit<Card, 'toneColor' | 'toneBg'>> = [
    {
      key: 'users',
      label: '用户',
      value: fmt(props.data?.activeUsers),
      icon: User,
      tone: 'primary',
      spark: activeSeries,
      sub: { label: '新增', value: fmt(props.data?.newUsers) },
      delta: pctDelta(activeSeries),
    },
    {
      key: 'logins',
      label: '登录',
      value: fmt(props.data?.loginCount),
      icon: CircleCheck,
      tone: 'info',
      spark: loginSeries,
      sub: { label: '失败', value: fmt(props.data?.loginFailCount) },
      delta: pctDelta(loginSeries),
    },
    {
      key: 'online',
      label: '在线',
      value: fmt(props.data?.onlineUsers),
      icon: Monitor,
      tone: 'success',
      sub: { label: '峰值', value: fmt(props.data?.onlinePeak) },
    },
    {
      key: 'duration',
      label: '平均会话时长',
      value: sec(props.data?.avgSessionSeconds),
      icon: Timer,
      tone: 'warning',
      spark: durSeries,
      delta: pctDelta(durSeries),
    },
  ]
  return raw.map(m => ({ ...m, toneColor: TONES[m.tone].c, toneBg: TONES[m.tone].bg }))
})
</script>

<style scoped>
.tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(var(--dash-tile-min, 180px), 1fr));
  gap: var(--dash-gap, 16px);
}
.tile {
  border-radius: 10px;
  background: var(--sso-tech-panel, var(--card-bg-color));
  border: 1px solid var(--sso-tech-panel-border, var(--border-color));
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  box-shadow: var(--sso-tech-shadow, none);
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}
.tile:hover {
  /* 不做 translateY：上移 2px 会让顶部边框在视觉上消失（被上方区域遮住） */
  border-color: var(--sso-tech-panel-hover-border, var(--el-border-color-light));
  box-shadow: var(--sso-tech-shadow-hover, var(--el-box-shadow-light));
}
.tile :deep(.el-card__body) {
  padding: var(--dash-card-pad-y, 20px) var(--dash-card-pad-x, 18px);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.cardHead {
  display: flex;
  align-items: center;
  gap: 10px;
}
.tileIcon {
  width: calc(var(--dash-icon, 52px) * 0.72);
  height: calc(var(--dash-icon, 52px) * 0.72);
  flex-shrink: 0;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.label {
  color: var(--sso-tech-text-2, var(--el-text-color-secondary));
  font-size: var(--dash-font-base, 14px);
  letter-spacing: 0.2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.valueRow {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}
.value {
  font-size: var(--dash-metric-font, 28px);
  font-weight: 700;
  color: var(--sso-tech-text, var(--el-text-color-primary));
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-shadow: 0 0 18px var(--sso-tech-glow-2, transparent);
}
.delta {
  display: inline-flex;
  align-items: center;
  gap: 1px;
  font-size: 12px;
  font-weight: 600;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}
.delta.up { color: var(--el-color-success); }
.delta.down { color: var(--el-color-danger); }
.footRow {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8px;
  min-height: 24px;
}
.sub {
  font-size: 12px;
  color: var(--sso-tech-text-2, var(--el-text-color-secondary));
  white-space: nowrap;
}
.sub b {
  color: var(--sso-tech-text, var(--el-text-color-primary));
  font-weight: 600;
}
.sparkSlot {
  flex: 1;
  min-width: 0;
  height: 24px;
  display: flex;
  justify-content: flex-end;
}
</style>
