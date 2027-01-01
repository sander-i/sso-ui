<script lang="ts" setup>
import { onMounted, nextTick, provide, ref } from "vue";
import { initTheme } from '@/themes';
import { startAuthWatchdog } from '@/utils/auth-watchdog';
import ThemeDebugOverlay from '@/components/ThemeDebugOverlay.vue';

const isRouterAlive = ref(true);
const debugOverlay = import.meta.env.DEV;
const reload = () => {
  isRouterAlive.value = false
  nextTick(() => {
    isRouterAlive.value = true
  });
}

provide('reload', reload);

onMounted(() => {
  initTheme();
  // 登录态看门狗：其它平台统一登出 / SSO 会话失效时，把 sso-ui 自身拉回登录页
  startAuthWatchdog();
});

</script>

<template>
  <div id="app">
    <!--    <el-watermark :font="font" number="15" :content="currentUser">-->
    <!--    </el-watermark>-->
    <router-view v-if="isRouterAlive" />
    <ThemeDebugOverlay v-if="debugOverlay" />
  </div>
</template>
