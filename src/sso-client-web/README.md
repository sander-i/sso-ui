# sso-client-web 前端通用接入包

> 来源版本：sso-client-web v1.0.0（2026-10-09）。接入方整体复制本目录（如 `src/sso-web/`）即可；SDK 升级时同步本目录。
>
> 后端接入（pom.xml 依赖、application.yml 配置、SQL 建号）见 SSO 应用管理页「接入指南」，本目录只负责浏览器侧。

## 文件说明

| 文件 | 用途 |
| --- | --- |
| `auth.ts` | `createSsoAuth`：登录态存取、/me 校验、退出、401 防抖跳转（核心） |
| `types.ts` | 类型定义 |
| `guard.ts` | `createSsoGuard`：vue-router 路由守卫模板 |
| `http.ts` | `installAxiosAuth`：axios 实例 401 统一处理 |
| `sso.ts` | 旧版 `createSsoWeb`（跳登录/验登录/退出三函数，兼容保留） |
| `index.ts` | 汇总导出 |

## 接入步骤（Vue3 + vue-router + axios）

### 1. 复制文件

将本目录（全部 .ts 平铺文件）复制到业务前端 `src/sso-web/`。

### 2. 创建实例（如 src/auth/sso-auth.ts）

```ts
import { createSsoAuth } from '@/sso-web'
import httpRequest from '@/request'          // 业务 axios 实例（可省略，默认 fetch）
import type { SsoUser } from '@/sso-web'

export const ssoAuth = createSsoAuth({
  loginPath: '/am/sso/login',                // 经网关/代理到后端 SDK 的端点（按实际前缀填写）
  logoutPath: '/am/sso/logout',
  mePath: '/am/sso/me',
  storagePrefix: 'am',                       // 本地键：amToken / amPermissions / amUserProfile / amSessionVerified
  request: {                                 // 注入业务 axios，复用其拦截器与统一响应解包
    get: (url) => httpRequest({ url, method: 'get' }),
    post: (url) => httpRequest({ url, method: 'post' })
  },
  onProfile: (raw: SsoUser) => ({            // 按业务资料结构映射（可选，默认直通）
    user: { id: raw.userId, name: raw.name || raw.account || '' },
    permissions: (raw.profile?.permissions as any[]) || []
  })
})
```

### 3. 路由守卫（1 处）

```ts
import { createSsoGuard } from '@/sso-web'
import { ssoAuth } from '@/auth/sso-auth'

const ssoGuard = createSsoGuard(ssoAuth, {
  requiresAuth: (to) => !to.meta?.public,
  permissions: (to) => (to.meta?.permissions as string[]) || []
})

router.beforeEach(async (to) => ssoGuard(to))
```

### 4. axios 401 挂载（1 处）

```ts
import { installAxiosAuth } from '@/sso-web'
import { ssoAuth } from '@/auth/sso-auth'

installAxiosAuth(httpRequest, ssoAuth, {
  skip: (config) => String(config?.url || '').includes('/sso/me'),
  onAuthFailure: () => { /* 防抖期内未跳转时的提示，如 toast「登录已过期」 */ }
})
```

### 5. 退出按钮

```ts
await ssoAuth.logout()   // 清本地会话 -> 跳 SSO 全局登出 -> 回登录页
```

## createSsoAuth 配置

| 配置 | 默认值 | 说明 |
| --- | --- | --- |
| loginPath | /sso/login | 登录入口（浏览器跳转后由 SDK 302 到 SSO 授权端点） |
| logoutPath | /sso/logout | 退出接口（POST，返回 { ssoLogoutUrl }） |
| mePath | /sso/me | 当前用户接口（GET，返回 { userId, account, name, profile }） |
| storagePrefix | sso | 本地存储键前缀 |
| request | fetch | 自定义请求器（{get, post} → Promise；返回 R 体或 axios 响应均可） |
| onProfile | 直通 | /me 原始数据 → 业务资料对象 适配回调 |
| fallbackPath | / | logout 未取到 ssoLogoutUrl 时的兜底跳转 |

## 返回 API（节选）

| API | 说明 |
| --- | --- |
| userProfileRef | 业务资料 vue ref，UI 直接订阅（响应式） |
| getToken / setToken | 本地登录标记（= /me 的 userId 字符串） |
| getPermissions / setPermissions | 权限码数组存取（提取兼容 string[] 与 [{code}]） |
| getSessionVerified / setSessionVerified | 本次浏览器会话是否已通过 /me 验证 |
| clearSession | 清空本地会话（4 个存储键 + userProfileRef） |
| redirectToSso(redirectPath?) | 跳转 SDK 登录入口（默认回跳当前站点 /） |
| fetchMe / verifyLogin / refreshMe | 请求 /me；校验并写入本地会话；已登录态刷新 |
| logout({fallback}?) | 退出全流程；无 ssoLogoutUrl 时走 fallback 或 fallbackPath |
| handleAuthFailure | 401 统一处理；返回是否由本次调用触发跳转（防抖） |

## 注意事项

- 所有请求同源发送（浏览器 → 网关/nginx → 后端 SDK 端点），不涉及跨域 cookie。
- SDK 会话 cookie 为 httpOnly，前端不可读；/me 的 userId 即本地登录标记。
- 后端登录 cookie 的 name/path/domain/sameSite/maxAge 由后端 kisso 配置（`kisso.config.*`）决定；HTTPS 下 secure 自动附加。
- 注入 axios 时确认该实例已开启等价于 `credentials: 'include'` 的凭据策略（axios 默认 withCredentials=false，需按项目配置）。
- `sso.ts` 的 `createSsoWeb` 为旧版精简接口，新项目建议直接用 `createSsoAuth`。

## v1.1（2026-10-11）：OIDC 与双登出

### 登出模式（createSsoAuth）
```ts
await auth.logout()                      // 默认全局：清本地会话 -> 跳 SSO end_session -> SSO 通知其他端
await auth.logout({ mode: 'local' })     // 本地登出：仅清当前端 SDK 会话与本地存储，不跳 SSO
await auth.logout({ mode: 'global', fallback: () => router.push('/login') })
```
配置项：`logoutPath`（本地，默认 /sso/logout）、`logoutGlobalPath`（全局，默认 /sso/logout/global，返回 { ssoLogoutUrl }）。

### SPA 公共客户端（createSsoSpaAuth）
纯前端应用（clientType=web-spa）：授权码 + PKCE(S256)，无 client_secret，Token 存 sessionStorage。

```ts
import { createSsoSpaAuth } from './sso-client-web'

const spa = createSsoSpaAuth({
  clientId: 'xxx',
  redirectUri: window.location.origin + '/sso-callback',
  postLogoutRedirectUri: window.location.origin + '/login',
  serverUrl: ''            // 同源反代；跨域填 SSO 地址（需 SSO 侧 CORS 放行）
})

// 登录：生成 state/nonce/PKCE 后跳转 /oauth/authorize
await spa.login('/dashboard')

// 回调页：
if (await spa.handleCallback()) {
  location.replace(spa.getReturnPath())
}

// 取用户：优先用 id_token claims，或调 /oauth/userinfo
const user = spa.getUser()
// 刷新（offline_access）：拿新 AT（RT 轮换）
await spa.refresh()
// 登出：全局调 end_session；本地仅吊销 refresh_token 并清本地
await spa.logout()                      // global
await spa.logout({ mode: 'local' })     // local
```

安全约定：原生端与 SPA 均使用系统浏览器/浏览器标签，禁止 WebView；生产环境务必使用 HTTPS（PKCE 之外再加防线）。

## v1.3.0（2026-10-13）：心跳检测（登录态保活）

定时 GET 定制化接口 `{customizationPath}?client_id={clientId}`（免登录，credentials: include，8s 超时），从 `data.features.heartbeatIntervalSeconds` 读取心跳间隔并自适应——间隔为 0 时自动停止；连续失败 3 次视为登录态失效，触发 `onExpired` 后自动停止；页面隐藏（visibilitychange）暂停请求、可见恢复。间隔配置来源：管理端「接入应用 -> 定制化 -> 功能定制 -> 心跳检测间隔」。

```ts
import { startSsoHeartbeat } from '@/sso-web'

// 登录成功后启动（路由守卫验证通过 / 登录回调成功时）
const heartbeat = startSsoHeartbeat({
  clientId: 'sso_xxx',
  customizationPath: '/sso/customization',   // 经接入方 nginx 反代到 SSO 的定制化接口
  onExpired: () => ssoAuth.handleAuthFailure()   // 连续失败视为登录态失效
})

// 需要精细控制时改用 createSsoHeartbeat 拿句柄：
// heartbeat.stop() / heartbeat.restart(10) / heartbeat.isRunning()
// heartbeat.getLastConfig() / heartbeat.getIntervalSeconds()
```

配置项（SsoHeartbeatOptions）：`clientId`、`customizationPath`、`intervalSeconds`（初始间隔，默认 5，服务端配置会覆盖）、`onExpired`、`onConfigLoaded`（每次拉到定制化配置回调，可读 allowRegister 等）、`onAccountChanged`（心跳记住上次账号，与本次不一致即视为切换登录，回调参数 `{ account, userId, previousAccount, previousUserId }`，接入方应据此重新加载用户信息）。


## v1.4（2026-10-15）：心跳统一实现

- 心跳以 BFF /me 为主校验：能感知本端会话失效（SSO 全局退出后 /me 返回未登录）。
- 间隔由 SSO 定制化接口 features.heartbeatIntervalSeconds 低频校正，0 表示关闭。
- 间隔优先级：显式 intervalSeconds > localStorage/cookie > 服务端 > 默认 5 秒。

```ts
import { createSsoHeartbeat } from '@/sso-web'

const hb = createSsoHeartbeat({
  clientId: 'sso_xxx',
  mePath: '/xxx/sso/me',
  customizationPath: '/sso/oauth/customization',
  onExpired: () => ssoAuth.handleAuthFailure(),
  // 账号切换感知：与上次 /me 校验到的账号不一致时触发，应重新加载用户信息
  onAccountChanged: (info) => {
    console.warn('[sso] 账号已切换，重新加载用户信息', info)
    ssoAuth.clearSession()
    window.location.reload()
  }
})
hb.start()
```

## v1.5.0（2026-10-15）：心跳支持账号切换感知

- 心跳在 /me 主校验成功后记住「本次账号」（account / userId）；首次校验只记录、不回调，避免登录初始化被误判为切换。
- 下次校验与上次不一致 → 视为在 SSO 切换了登录账号，触发 `onAccountChanged(info)`。
- 接入方应在回调中重新加载用户信息（推荐：清空本地会话后整页重载），否则界面会一直展示旧账号资料，直到手动刷新。
