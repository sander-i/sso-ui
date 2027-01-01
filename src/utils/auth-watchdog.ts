// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

// 登录态看门狗：监听「其它平台退出登录 / SSO 会话失效」，把 sso-ui 自身拉回登录页
//
// 背景：统一登出（am/guard 等接入方调用 SSO /oauth/logout）只会通知各接入应用的
// logoutCallbackUrl，sso-ui 自身不在这条通知链上；若用户正停留在 sso-ui 页面（首页 / 应用管理），
// 页面不会主动跳登录页，直到下一次路由跳转或接口 401。
//
// 机制：定时（默认 5s）调用 SDK 的 verify 接口确认 SSO 会话；会话已失效则整页跳转登录页并带上回跳地址。
// 另外在标签页重新可见（visibilitychange）时立即补一次，切回页面即可发现已被登出。
import { getVerify } from '@/request/apis/kisso/html5';
import router from '@/router';

/** 默认轮询间隔（毫秒） */
const DEFAULT_INTERVAL_MS = 10000;

/**
 * 无需校验的路径（登录页自身有轮询；预览页为免登录演示；错误页不参与，避免重定向循环）。
 * 直接取自路由表 meta.public，新增公开页只需在 router 中标记，不会再被静默踢回登录页。
 */
const WHITE_LIST = new Set(
  router.getRoutes()
    .filter(route => route.meta.public === true)
    .map(route => route.path),
);

let timer: ReturnType<typeof setInterval> | null = null;
let visibilityHandler: (() => void) | null = null;
/** 单次网络异常不计入「未登录」；仅当接口明确返回未登录时才跳转 */
let polling = false;

const currentPath = (): string => window.location.pathname + window.location.search;

const inWhiteList = (): boolean => WHITE_LIST.has(window.location.pathname);

/** 校验一次：接口明确返回未登录 → 跳登录页；网络异常静默忽略（不误杀登录态） */
const checkOnce = (): void => {
  if (polling || inWhiteList()) return;
  // 记录发起时的地址：请求返回时用户可能已切到白名单页面，不能拿新地址当回跳
  const origin = currentPath();
  polling = true;
  getVerify().then((res: any) => {
    // 响应形态：{ success, data }；data 为空即未登录（与路由守卫 checkLogin 判定一致）
    if (res && res.data == null) {
      // 请求期间用户已离开受保护页面（或页面已卸载），放弃跳转
      if (inWhiteList() || currentPath() !== origin) return;
      stopAuthWatchdog();
      window.location.replace('/login?redirect=' + encodeURIComponent(origin));
    }
  }).catch(() => {
    // 网络抖动 / 后端不可达：保持登录态，等待下一轮
  }).finally(() => {
    polling = false;
  });
};

/** 启动看门狗（幂等；登录页等白名单路径下自动空转） */
export const startAuthWatchdog = (intervalMs: number = DEFAULT_INTERVAL_MS): void => {
  if (timer) return;
  timer = setInterval(checkOnce, intervalMs);
  visibilityHandler = () => {
    if (document.visibilityState === 'visible') checkOnce();
  };
  document.addEventListener('visibilitychange', visibilityHandler);
  checkOnce();
};

/** 停止看门狗（幂等） */
export const stopAuthWatchdog = (): void => {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  if (visibilityHandler) {
    document.removeEventListener('visibilitychange', visibilityHandler);
    visibilityHandler = null;
  }
};

/** 是否运行中 */
export const isAuthWatchdogRunning = (): boolean => timer !== null;
