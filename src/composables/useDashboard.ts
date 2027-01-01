// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import dayjs from 'dayjs'
import {
  getDashboardOverview,
  getDashboardOnline,
  getDashboardLoginTrend,
  getDashboardUserGrowth,
  getDashboardSessionDuration,
  getDashboardSessionIntervals,
} from '@/request/apis/dashboard'
import type {
  AuthSessionRow,
  DashboardOverview,
  LoginTrendRow,
  UserGrowthRow,
  SessionDurationRow,
  SessionInterval,
} from '@/request/apis/dashboard'

export type { AuthSessionRow }

export interface GanttDateState {
  date: string
  intervals: SessionInterval[]
}

/**
 * 运行时数组兜底：接口返回非 JSON（如 SPA fallback 的 HTML）时，
 * axios 的 transformResponse 会把解析失败的 Error 当作成功结果 fulfilled 出来，
 * 直接 .map/.filter 会崩掉整页。
 */
function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : []
}

export function useDashboard() {
  const loading = ref(false)
  const overview = ref<DashboardOverview | null>(null)
  const onlineRows = ref<AuthSessionRow[]>([])
  const loginTrendRows = ref<LoginTrendRow[]>([])
  const userGrowthRows = ref<UserGrowthRow[]>([])
  const sessionDurationRows = ref<SessionDurationRow[]>([])
  const gantt = ref<GanttDateState>({ date: dayjs().format('YYYY-MM-DD'), intervals: [] })
  // 用户已选但数据未回填的日期。切换日期时先写这里，刷新（fetchAll）必须沿用它，
  // 否则刷新会退回 gantt.date 的旧值，造成「选择器显示 10-21、图里是 10-22」
  const pendingDate = ref(gantt.value.date)

  // 每次发起会话区间请求就递增；响应回来时若不是最新一次，丢弃。
  // 「刷新数据」与切换日期会并发发出两个不同日期的请求，慢的旧响应
  // 会覆盖新日期数据
  let ganttReqSeq = 0

  async function fetchGantt(date: string) {
    pendingDate.value = date
    const seq = ++ganttReqSeq
    try {
      const intervals = await getDashboardSessionIntervals({ date })
      if (seq !== ganttReqSeq) return
      gantt.value = { date, intervals: asArray<SessionInterval>(intervals) }
    } catch (e) {
      if (seq !== ganttReqSeq) return
      console.error('加载会话区间失败', e)
      ElMessage.error('会话区间加载失败，请稍后重试')
      gantt.value = { date, intervals: [] }
    }
  }

  async function fetchAll() {
    loading.value = true
    try {
      const to = dayjs().format('YYYY-MM-DD')
      const from30 = dayjs().subtract(29, 'day').format('YYYY-MM-DD')
      const requestedDate = pendingDate.value
      const seq = ++ganttReqSeq
      const results = await Promise.allSettled([
        getDashboardOverview(),
        getDashboardOnline(),
        getDashboardLoginTrend({ from: from30, to }),
        getDashboardUserGrowth({ from: from30, to }),
        getDashboardSessionDuration({ from: from30, to }),
        getDashboardSessionIntervals({ date: requestedDate }),
      ])
      const failures = results.filter(r => r.status === 'rejected')
      if (failures.length) {
        // 接口失败与「确实没有数据」必须区分：否则后端故障看起来就是空看板
        console.error('看板部分数据加载失败', failures.map(r => (r as PromiseRejectedResult).reason))
        ElMessage.error('看板数据加载失败，请稍后重试')
      }
      // allSettled 的结果是联合类型，按下标逐个收窄回各自接口的返回类型
      const valueAt = <T>(index: number): T | null => {
        const r = results[index]
        return r.status === 'fulfilled' ? (r.value as T) : null
      }
      overview.value = valueAt<DashboardOverview>(0)
      onlineRows.value = asArray<AuthSessionRow>(valueAt<AuthSessionRow[]>(1))
      loginTrendRows.value = asArray<LoginTrendRow>(valueAt<LoginTrendRow[]>(2))
      userGrowthRows.value = asArray<UserGrowthRow>(valueAt<UserGrowthRow[]>(3))
      sessionDurationRows.value = asArray<SessionDurationRow>(valueAt<SessionDurationRow[]>(4))
      // 期间若用户切了日期（ganttReqSeq 已变），这次响应属于旧日期，丢弃
      if (seq === ganttReqSeq) {
        gantt.value = {
          date: requestedDate,
          intervals: asArray<SessionInterval>(valueAt<SessionInterval[]>(5)),
        }
      }
    } finally {
      // 无论成功、失败还是提前 return，都不能让看板一直转圈
      loading.value = false
    }
  }

  onMounted(fetchAll)

  return {
    loading, overview, onlineRows, loginTrendRows, userGrowthRows, sessionDurationRows, gantt, pendingDate,
    fetchAll, fetchGantt,
  }
}
