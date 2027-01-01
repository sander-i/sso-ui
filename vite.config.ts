// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import Components from 'unplugin-vue-components/vite'
import AutoImport from 'unplugin-auto-import/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
import { legacyCssCompat } from './vite-plugins/legacy-css-compat.mjs'
import { wallThumbs } from './vite-plugins/wall-thumbs.mjs'

export default defineConfig(({ mode }) => {
  // 加载环境变量（兼容命令行模式）
  // AM_ 前缀仅用于本配置文件（dev 代理注入请求头），不会进入 import.meta.env
  const env = loadEnv(mode, process.cwd(), ['VITE_', 'NODE_', 'AM_'])
  // 构建 profile（dev/sit/uat/pre/pro），不要用 mode==='production' 判断：
  // 本项目的 build 脚本一律传 --mode <profile>，mode 永远不会是 'production'
  const isProdBuild = env.VITE_ENV === 'pro'

  // AM 内部令牌：仅用于 dev 代理注入 X-Internal-Token，不会进入前端产物。
  // 同时兼容旧变量名 VITE_AM_INTERNAL_TOKEN，避免历史 .env 升级后代理静默丢掉令牌
  const amInternalToken = env.AM_INTERNAL_TOKEN || env.VITE_AM_INTERNAL_TOKEN || ''

  // 动态生成代理配置
  const createProxy = (prefix: string, target: string, extraHeaders: Record<string, string> = {}) => ({
    target,
    changeOrigin: true,
    rewrite: (path: string) => path.replace(new RegExp(`^${prefix}`), ''),
    headers: extraHeaders,
  })

  // 缺失前缀/目标时跳过该条代理，避免生成 "undefined" 这样的键与 rewrite 正则；
  // 环境变量缺失时给出警告并点名缺的是哪个，避免代理"静默消失"难以排查
  const buildProxy = () => {
    const proxy: Record<string, ReturnType<typeof createProxy>> = {}
    const warnMissing = (label: string, vars: string[]) => {
      const missing = vars.filter((name) => !env[name])
      if (missing.length) {
        console.warn(`[vite] 警告: ${label} 代理缺少环境变量 ${missing.join(', ')}，已跳过该代理`)
        return true
      }
      return false
    }
    if (!warnMissing('AM', ['VITE_API_AM_BASE', 'VITE_API_AM_URL'])) {
      proxy[env.VITE_API_AM_BASE] = createProxy(env.VITE_API_AM_BASE, env.VITE_API_AM_URL, {
        // 与生产 nginx 一致：内部令牌只在开发代理层注入，不进入前端代码
        ...(amInternalToken ? { 'X-Internal-Token': amInternalToken } : {}),
      })
      if (!amInternalToken) {
        // 缺令牌时 AM 的 /internal/** 会返回 success=false（无权访问），
        // dashboard 与平台导航会整片空白，这里必须点名而不是静默
        console.warn('[vite] 警告: 未配置 AM_INTERNAL_TOKEN，AM 内部接口（dashboard/平台导航）将返回「无权访问」，请在 .env.local 设置')
      }
    }
    if (!warnMissing('SSO', ['VITE_API_SSO_BASE', 'VITE_API_SSO_URL'])) {
      proxy[env.VITE_API_SSO_BASE] = createProxy(env.VITE_API_SSO_BASE, env.VITE_API_SSO_URL)
    }
    return proxy
  }

  // 安全提示：dev server 监听 0.0.0.0 时局域网内任何设备都能访问，
  // 而 AM 代理会替请求注入内部令牌，等于把内部接口暴露给 LAN。
  // 这里保持 0.0.0.0 不破坏真机联调流程，仅在配置了令牌时明确告警。
  if (amInternalToken) {
    console.warn(
      '[vite] 警告: 已配置 AM_INTERNAL_TOKEN，且 dev server host=0.0.0.0（局域网可访问）。' +
      'AM 内部接口会随代理暴露给同一网络内的其他设备，请勿在不可信网络中使用。'
    )
  }

  return {
    base: '/', // 强制使用相对路径
    build: {
      // 兼容旧内核：默认 target(modules) 面向 Chrome 87+，而部分安卓机浏览器/WebView 仍为
      // Chrome 78（不支持可选链 ?.、空值合并 ?? 等）。降到 chrome78 / safari13 让 esbuild 转译，
      // 避免旧机白屏（SyntaxError: Unexpected token '?'）。
      target: ['chrome78', 'safari13'],
      manifest: isProdBuild,
      sourcemap: !isProdBuild,
      assetsDir: 'static', // 自定义静态资源目录
      chunkSizeWarningLimit: 1000, // 调大 chunk 警告阈值
      rollupOptions: {
        output: {
          // 分包用函数匹配：对象形式只匹配精确模块 id，
          // 而 EChart.vue 引入的是 echarts/core、echarts/charts 等子路径
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined
            if (/[\\/]node_modules[\\/](vue|vue-router)[\\/]/.test(id)) return 'vendor'
            if (/[\\/]node_modules[\\/]axios[\\/]/.test(id)) return 'utils'
            if (/[\\/]node_modules[\\/](echarts|zrender)[\\/]/.test(id)) return 'echarts'
            return undefined
          }
        }
      }
    },
    plugins: [
      vue(),
      tailwindcss(),
      // 旧内核兼容：产物 CSS 去掉 @layer / @container 包装（低版本 WebView 不支持）
      legacyCssCompat(),
      // 生日照片墙：wall/ 原图 → wall-opt/ 缩略图（dev 启动、构建、新增图片时自动重建）
      wallThumbs(),
      AutoImport({
        resolvers: [ElementPlusResolver()],
        dts: false,
      }),
      Components({
        resolvers: [ElementPlusResolver()],
        dts: false,
      }),
    ],
    css: {
      modules: {
        // 开发环境保留可读的文件名/类名，生产构建用短哈希减小产物体积。
        // 用 VITE_ENV 判断而非 mode：build 脚本传的是 --mode <profile>
        generateScopedName: isProdBuild
          ? '[hash:base64:6]'
          : '[name]__[local]__[hash:base64:5]',
      },
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        '~': '/src'
      }
    },
    server: {
      host: '0.0.0.0',
      port: 8688,
      // 不用 allowedHosts: true（会关闭 Host 头/DNS rebinding 保护）。
      // 默认只放行本机地址；联调域名（如 sso.example.com）与局域网 IP 由 VITE_ALLOWED_HOSTS 注入。
      allowedHosts: [
        'localhost', '127.0.0.1', '::1',
        ...(env.VITE_ALLOWED_HOSTS ? env.VITE_ALLOWED_HOSTS.split(',').map((h: string) => h.trim()).filter(Boolean) : []),
      ],
      // 临时设计/截图目录常带 Chrome profile 锁文件；不排除会让 dev watcher 直接 EBUSY 退出。
      watch: {
        ignored: ['**/.tmp-holiday/**', '**/.tmp-design-audit/**'],
      },
      proxy: buildProxy()
    },
  }
})