<template>
  <div :class="styles.homeContainer">
    <el-container :class="styles.homeElContainer">
      <el-header :class="styles.homeHeader">
        <div :class="styles.headerContent">
          <div :class="styles.headerLeft">
            <img :class="styles.headerLogo" :src="logoUrl" alt="SSO" />
            <span :class="styles.headerTitle">SSO 统一认证中心</span>
          </div>
          <div :class="styles.headerRight">
            <ThemeControl />
            <el-dropdown @command="onUserCommand">
              <span :class="styles.userTrigger">
                <el-avatar :size="32" :icon="UserFilled" />
              </span>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="logout">退出登录</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>
        </div>
      </el-header>

      <el-main :class="styles.homeMain">
        <div :class="styles.dashboard">
          <div :class="styles.dashSection">
            <PlatformNav :items="navItems" :loading="navLoading" />
            <div :class="styles.tabsBar">
              <el-tabs v-model="activeTab" :class="styles.tabsFlex">
                <el-tab-pane label="概览" name="overview">
                  <div :class="styles.dashOverview">
                    <MetricTiles :data="overview" :loading="loading" :trends="overviewTrends" />
                    <div :class="styles.dashRow">
                      <LoginTrendChart :rows="loginTrendRows" :loading="loading" />
                      <UserGrowthChart :rows="userGrowthRows" :loading="loading" />
                    </div>
                  </div>
                </el-tab-pane>
                <el-tab-pane label="会话" name="session" lazy>
                  <div :class="styles.dashStack">
                    <div :class="styles.dashStackMain">
                      <SessionGanttChart
                        v-model:device-filter="deviceFilter"
                        :intervals="gantt.intervals"
                        :loading="loading"
                        :date="gantt.date"
                        @date-change="fetchGantt"
                      />
                    </div>
                    <div :class="styles.dashStackSub">
                      <ConcurrencyChart
                        :intervals="gantt.intervals"
                        :loading="loading"
                        :date="gantt.date"
                        :device-filter="deviceFilter"
                      />
                    </div>
                  </div>
                </el-tab-pane>
                <el-tab-pane label="时长与在线" name="duration" lazy>
                  <div :class="styles.dashRow">
                    <SessionDurationChart :rows="sessionDurationRows" :loading="loading" />
                    <OnlineUsersChart :rows="onlineRows" :loading="loading" @refresh="fetchAll" />
                  </div>
                </el-tab-pane>
              </el-tabs>
              <el-button :class="styles.refreshBtn" :loading="loading" @click="fetchAll">刷新数据</el-button>
            </div>
          </div>
        </div>
      </el-main>
    </el-container>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { UserFilled } from '@element-plus/icons-vue'
import { getVerify, postGlobalLogout } from '@/request/apis/kisso/html5'
import ThemeControl from '@/components/ThemeControl.vue'
import logoUrl from '@/assets/logo.svg'
import styles from '@/themes/styles/home.module.css'

const router = useRouter()

import PlatformNav from '@/components/dashboard/PlatformNav.vue'
import { getDashboardNav, type PlatformNavItem } from '@/request/apis/dashboard'
import { useDashboard } from '@/composables/useDashboard'
import MetricTiles from '@/components/dashboard/MetricTiles.vue'
import LoginTrendChart from '@/components/dashboard/LoginTrendChart.vue'
import UserGrowthChart from '@/components/dashboard/UserGrowthChart.vue'
import SessionDurationChart from '@/components/dashboard/SessionDurationChart.vue'
import OnlineUsersChart from '@/components/dashboard/OnlineUsersChart.vue'
import SessionGanttChart from '@/components/dashboard/SessionGanttChart.vue'
import ConcurrencyChart from '@/components/dashboard/ConcurrencyChart.vue'

const {
  loading, overview, onlineRows, loginTrendRows, userGrowthRows,
  sessionDurationRows, gantt, fetchAll, fetchGantt,
} = useDashboard()

// 概览指标卡的 30 天迷你趋势：只传有日序列的指标
const overviewTrends = computed(() => ({
  loginTrend: loginTrendRows.value,
  userGrowth: userGrowthRows.value,
  sessionDuration: sessionDurationRows.value,
}))

// 平台导航：SSO 会话 userId -> AM 拉取有权限平台
const navItems = ref<PlatformNavItem[]>([])
const navLoading = ref(false)
const activeTab = ref('overview')
// 会话 Tab 的设备筛选：甘特图与并发曲线共用，保证两张图口径一致
const deviceFilter = ref<string | null>(null)
const fetchNav = async () => {
  navLoading.value = true
  try {
    // 走统一请求层拿会话 token（不再裸 fetch 硬编码路径）
    const vRes = await getVerify()
    const token = vRes && vRes.success ? vRes.data : null
    if (typeof token === 'string' && token.split('.').length === 3) {
      // JWT payload 是 base64url：先换成标准字符，再补足 4 的倍数 padding，
      // 否则 atob 会抛异常导致整个导航被吞成空数组
      const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
      const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
      const payload = JSON.parse(atob(padded))
      const userId = payload && payload.jti
      navItems.value = userId ? ((await getDashboardNav(userId)) || []) : []
    } else {
      navItems.value = []
    }
  } catch (e) {
    console.error('加载平台导航失败', e)
    navItems.value = []
  } finally {
    navLoading.value = false
  }
}
fetchNav()

const onUserCommand = (command: string) => {
  if (command === 'logout') {
    logout()
  }
}

/**
 * 全局退出登录：sso-ui 自身退出时同步清理 SSO 全局会话，
 * 并由 SSO 通知所有已接入应用登出（不再只清理当前端会话）
 */
const logout = () => {
  postGlobalLogout().then(() => {
    ElMessage.success('已退出登录')
    router.push('/login')
  }).catch((error) => {
    console.error('退出登录失败:', error)
    ElMessage.error('退出登录失败')
    router.push('/login')
  })
}
</script>
