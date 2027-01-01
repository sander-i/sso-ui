// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

import {createRouter, createWebHistory, RouteRecordRaw} from 'vue-router';

// 引入你的组件
import homePage from '@/views/home.vue';
import login from '@/views/login.vue';
import notFound from "@/views/not-found.vue";
import unauthorized from "@/views/unauthorized.vue";
import previewWeb from '@/views/preview-web.vue';
import previewAndroid from '@/views/preview-android.vue';
import appLogin from '@/views/app-login.vue';
import appResetPassword from '@/views/app-reset-password.vue';
import oauthConsent from '@/views/oauth-consent.vue';

// 定义路由
// meta.public：无需登录校验的公开页（auth-watchdog 直接读取，避免白名单与路由表双份维护）
const routes: RouteRecordRaw[] = [
    {path: '/', component: homePage},
    {path: '/login', component: login, meta: {public: true}},
    {path: '/app/login', component: appLogin, meta: {public: true}},
    {path: '/app/reset-password', component: appResetPassword, meta: {public: true}},
    {path: '/preview/web', component: previewWeb, meta: {public: true}},
    {path: '/preview/android', component: previewAndroid, meta: {public: true}},
    {path: '/404', component: notFound, meta: {public: true}},
    {path: '/notFound', component: notFound, meta: {public: true}},
    {path: '/unauthorized', component: unauthorized, meta: {public: true}},
    {path: '/oauth/consent', component: oauthConsent, meta: {public: true}},
];

// 创建router实例
const index = createRouter({
    history: createWebHistory(),
    routes,
});

// 在路由跳转前进行判断
index.beforeEach((to, from, next) => {
    if (to.matched.length === 0) {
        // 如果目标路由不存在，重定向到404
        next({path: '/notFound'});
        // } else if() { // 无权限
        //     next({path: '/unauthorized'});
    } else {
        // 继续路由跳转
        next();
    }
});

export default index;
