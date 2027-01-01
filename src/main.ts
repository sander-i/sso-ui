// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

import { createApp } from 'vue'
// 1. 令牌：必须早于 Element Plus 与所有业务样式
import '@keystone/tokens/tokens.css'
// 2. UI 框架样式
// ElMessage 在各页面显式 import，按需样式需单独引入
import 'element-plus/es/components/message/style/css'
import App from './App.vue'
import { createTransfer } from './common/transfer.js'
import router from './router/index'
import { warnUnsupportedBrowser } from './utils/browser-capability'
import { initSkyWalking } from './utils/trace'
// 3. 框架变量桥：必须晚于 EP（含 views/App 间接引入的组件样式）
import '@keystone/adapter-element/element-bridge.css'
// 4. 业务样式：必须最后
import './styles/index.css'
import { applyTheme } from '@keystone/runtime-web'

const app = createApp(App)
// 浏览器链路探针：未配置 VITE_SW_COLLECTOR 时内部直接跳过
initSkyWalking()
const transfer = createTransfer()
app.provide('transfer', transfer)
app.provide('$router', router)
app.use(router)
// Keystone apply 层调用点（M1 空实现，M3 由它接管写入，勿删）
applyTheme()
app.mount('#app')

// 低版本 WebView 一次性提示（浏览器基线 Chromium ≥ 111，无整页回退）
warnUnsupportedBrowser()
