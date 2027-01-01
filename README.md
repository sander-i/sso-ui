# sso-ui

> SSO 统一认证中心前端 —— 基于 Vue 3 + Vite + Element Plus 的登录页、应用管理控制台与 OAuth2/OIDC 授权门户。

## 项目简介

**sso-ui** 是「跨域单点登录系统（sso）」的**认证前端门户**，与后端的 `sso-server` 配套部署（默认 `:8688` 提供页面，`sso-server` 默认 `:8443` 提供接口，经 `/sso` 前缀反代）。它承担：

- **统一登录页**：账号密码登录、注册、记住我，并支持 OAuth2 授权码回跳与多端（Web / 原生 App）登录页。
- **应用管理控制台**：接入应用的注册、查询、编辑、删除、密钥重置、接入指南与 SDK 打包下载。
- **OAuth2 授权门户**：平台授权确认（consent）、403 未授权、404 等配套页面。
- **主题与体验**：明暗 / 自动 / 节假日主题、登录态看门狗、登录页样式与功能定制化。

前端通过内置的 `sso-client-web` 包（`createSsoAuth` / `createSsoLogin` 等）与后端 SDK 契约对接，原生端（Android/iOS/macOS）复用同一套登录页样式。

---

## 技术栈

| 分类 | 选型 |
| --- | --- |
| 框架 | Vue 3.4 + Vite 5 + TypeScript 5.9 |
| UI | Element Plus 2.7 + @element-plus/icons |
| 路由 | vue-router 4.4（history 模式） |
| 请求 | axios 1.7（统一封装 `@/request`） |
| Cookie | js-cookie 3 / vue-cookies |
| 大数 | json-bigint（超长 ID 精度保护） |
| 包管理 | pnpm（含 workspace 配置） |

---

## 目录结构

```
sso-ui/
├── .env.example                  # 多环境变量模板（复制为 .env.dev / .env.sit / .env.pre / .env.pro）
├── vite.config.ts                # Vite 配置（端口 8688、/sso 代理到 sso-server）
├── vite-plugins/                 # 构建插件（旧内核 CSS 兼容、照片墙缩略图）
├── nginx/sso.conf                # 生产 Nginx 反代与安全头配置
├── bash/ubuntu/deploy/           # Linux 部署脚本（install/uninstall）
├── scripts/cutout.py             # 白底插画抠图工具（见「素材处理」）
├── src/
│   ├── App.vue                   # 根组件：初始化主题 + 启动登录态看门狗
│   ├── main.ts                   # 入口
│   ├── router/index.ts           # 路由表与全局守卫
│   ├── views/                    # 页面：login / app-login / home / apps / oauth-consent / unauthorized / not-found
│   ├── request/apis/            # 接口封装：kisso(html5) / oauth(clients,consent) / social(providers)
│   ├── sso-client-web/           # 内置 SSO 前端 SDK（auth / login / guard / http / heartbeat ...）
│   ├── store/cookies.ts          # Cookie 状态
│   ├── themes/                   # 主题：明暗/自动/节假日（themeStore / resolve / holidays）
│   ├── utils/                    # auth-watchdog（登出看门狗）、cookies、resolutionHandler
│   └── assets / static / css     # 图标、登录背景图、主题样式变量
└── sso-client-web/               # 独立发布的 SDK 副本（与 sso 仓库同源同步）
```

---

## 功能与实现

### 1. 统一登录与注册

- `views/login.vue`：账号密码登录（`POST /sso/kisso/token/login`）、注册（`POST /sso/register`）、记住我（`remember` 延长后端 cookie 有效期）。
- **站内弹窗登录**（sso-client-web v1.2.0）：`createSsoLogin` 以 XHR 同站直登 SSO 建立会话，避免整页跳转；失败时回退到「前往统一登录（新页面）」。
- **登录成功回跳**：优先 `redirect`（OAuth2 接入方携带的 `/oauth/authorize` 授权地址，做同源归一化避免跨域回落），其次旧版 `recover` 回调；均无则回首页。

### 2. 多端登录页（原生 App）

- `views/app-login.vue`：面向 Android/iOS/macOS 的原生端登录页，从跳转链接读取 `client_id`，调用 `GET /sso/oauth/customization` 拉取该应用的**登录页样式定制**（背景图 / 图标 / 标题 / 输入占位 / 卡片透明度 / 对齐方式），接口失败静默降级为默认样式，不阻塞登录。

### 3. 应用管理控制台

- `views/home.vue` + `views/apps/index.vue`：展示已接入应用列表与首页欢迎看板。
- 接入应用 CRUD：`GET/POST/PUT/DELETE /sso/admin/clients`，密钥重置 `POST /sso/admin/clients/{id}/secret`。
- **接入指南** `GET /sso/admin/clients/{id}/guide`：返回后端 pom 片段、yml 配置、nginx 配置、前后端接入方案（含真实密钥）与 SDK 版本。
- **SDK 打包下载**：支持 full / conf-web / conf / web 四种粒度打包（zip）。

### 4. 平台授权确认（Consent）

- `views/oauth-consent.vue`：对应 `POST /sso/oauth/consent/decision`，在用户首次登录某平台应用时展示授权范围，确认（allow）/拒绝（deny）后回跳。

### 5. 主题系统

- `themes/` 提供 **Light / Dark / Auto / Holiday** 四档主题：
  - `resolve.ts`：按时段（6:00-18:00 为白天）自动切换明暗。
  - `holidays.ts`：国庆节（10/1-10/7）、中秋节（农历近似 9/15-10/5）自动套用节日主题，并每节假日仅推送一次祝福通知（localStorage 去重）。
  - `themeStore.ts`：主题状态单一真相源（`pref` / `resolved`），持久化到 `localStorage['sso-theme']`。
- `ThemeControl.vue`：手动切换入口（自动 / 明暗 / 节日皮肤 / 时区），由平台定制化的 `capabilities` 驱动显隐与锁定；`initTheme()` 在 `App.vue` 挂载时初始化。

### 6. 登录态看门狗（全局登出感知）

- `utils/auth-watchdog.ts`：在 `App.vue` 挂载时 `startAuthWatchdog()`，周期性校验 SSO 会话（`GET /sso/kisso/token/verify`）。当检测到 SSO 侧会话失效（如其它端统一登出）时，将 sso-ui 自身拉回登录页，保证各端登出联动。

### 7. 登录页定制化

- `GET /sso/oauth/customization`（免登录）返回 `{ web, android, features }` 三段：
  - `web`：Web 登录页样式；`android`：原生端样式；`features.allowRegister`：是否开放注册；`features.heartbeatIntervalSeconds`：心跳间隔（前端 SDK 读取保活）。

### 8. 路由与守卫

- `router/index.ts`：`/`、`/login`、`/404`、`/unauthorized` 等；命中不到的路由统一重定向到 `/notFound`。
- 鉴权由后端 SDK + 前端 `sso-client-web` 路由守卫合作完成（见下方 SDK 说明）。

---

## 主要接口（经 /sso 代理前缀）

| 接口 | 说明 |
| --- | --- |
| POST /sso/kisso/token/login | 账号密码登录 |
| GET  /sso/kisso/token/verify | 校验登录态 |
| PUT  /sso/kisso/token/renewal | 刷新令牌 |
| DELETE /sso/kisso/token/logout | 退出登录 |
| GET  /sso/kisso/token/analysis | 解析 Token |
| POST /sso/register | 自助注册 |
| GET  /sso/oauth/customization | 登录页定制化配置 |
| POST /sso/oauth/consent/decision | 平台授权确认 |
| GET/POST/PUT/DELETE /sso/admin/clients | 接入应用管理 |
| GET  /sso/admin/clients/{id}/guide | 接入指南 |

> 完整 OAuth2/OIDC 端点（authorize / token / userinfo / jwks / logout 等）由 `sso-server` 提供，详见后端仓库 `sso/README.md`。

---

## 本地开发

```bash
cp .env.example .env.dev  # 按本地环境调整 VITE_API_SSO_URL / VITE_API_AM_URL 等
pnpm install              # 安装依赖
pnpm dev                  # 开发模式（vite --mode dev，端口 8688）
# 其它环境：pnpm sit / pre / pro
```

Vite 通过 `proxy` 把 `.env` 中的 `VITE_API_SSO_BASE` 前缀代理到 `VITE_API_SSO_URL`（指向 sso-server，如 `http://localhost:8443`），实现开发期免跨域。

> **依赖说明**：`@keystone/*`（`adapter-element`、`preset-tailwind`、`runtime-core`、`runtime-web`、`skins`、`tokens`）是配套的 Keystone 设计系统包。
> 若 `pnpm install` 解析不到它们（`ERR_PNPM_FETCH_404`），需要先把 `@keystone/*` 发布到公共 npm，或通过 `.npmrc` 的
> `@keystone:registry` 指向可访问的制品库后再安装。

## 生产构建

```bash
pnpm build:dev          # 构建 dev 产物（同 sit/pre/pro 等）
# 产物为静态资源，配合 nginx/sso.conf 反代到 sso-server
```

Nginx（`nginx/sso.conf`）负责：
- 前端静态资源长期缓存（`js|css|png|...` 1 年 immutable），HTML 不缓存；
- `/sso` 前缀反代到 sso-server（含 WebSocket upgrade、长超时）；
- 安全响应头：`X-Frame-Options`、`X-Content-Type-Options`、`X-XSS-Protection`、`Referrer-Policy`。

## 部署

- `bash/ubuntu/deploy/install_sso.sh`：Linux 部署（含 systemd/反向代理与日志轮转，参考同仓库 sso）；`uninstall_sso.sh` 卸载。
- 前端为纯静态产物，推荐以 Nginx 托管；后端接口需与 `sso-server` 同域或经 `/sso` 反代，避免跨站 Cookie 受限。

---

## 环境变量

| 变量 | 说明 |
| --- | --- |
| VITE_API_SSO_BASE | 前端请求 SSO 接口的路径前缀（如 `/sso`） |
| VITE_API_SSO_URL | 开发代理目标（sso-server 地址，如 `http://localhost:8443`） |
| VITE_API_AM_BASE | 前端请求 AM 接口的路径前缀（如 `/am`） |
| VITE_API_AM_URL | 开发代理目标（AM 后端地址，如 `http://localhost:6577/iam`） |
| VITE_ALLOWED_HOSTS | dev server 额外允许的 Host（逗号分隔，可选） |
| VITE_SSO_LOGIN_ENDPOINT | 站内弹窗登录端点（默认 `${host}:8443/kisso/token/login`） |
| VITE_ENV | 构建环境标识（pro 时关闭 sourcemap） |

---

## 素材处理

### 白底插画抠图（`scripts/cutout.py`）

登录页左栏的人物图需要透明背景才能压在照片上又不遮挡人物。脚本把白底 JPG 抠成透明 PNG。

依赖：

```bash
python -m pip install pillow numpy
```

用法：

```bash
# 最简：输出 同目录/<原名>-cutout.png
pnpm cutout src/static/login/314715.jpg

# 指定输出 + 出明暗双底预览（检查白边）
pnpm cutout src/static/login/314715.jpg -o src/static/login/314715-cutout.png --preview

# 边缘有噪点/渐变时调大容差；批量用 --outdir
pnpm cutout a.jpg b.jpg --outdir src/static/login/cutout -t 32
```

| 参数 | 作用 |
|---|---|
| `-t, --tolerance` | 背景容差 0-255，默认 24。边缘有噪点或渐变时调大 |
| `--bg` | 背景色，`R,G,B` 或 `#RRGGBB`，默认纯白 |
| `-f, --feather` | 羽化半径，默认 0.6，0 关闭 |
| `--no-crop` | 不裁四周透明留白 |
| `--no-unmix` | 不做边缘去白蒙版（会留白边） |
| `--preview` | 另出深/浅底并排预览图 |

原理：四边泛洪只把与边缘连通的近背景色判为背景（人物内部的白围裙不会被误删），
再按亮度反推边缘 alpha 并反解白蒙版，最后羽化 + 裁留白。

脚本会把 stdout/stderr 切到 UTF-8，Windows 控制台不再乱码。

---

## 与 sso 后端的关系

- 本仓库是**前端门户**，认证/授权/令牌逻辑全在后端 `sso`（`sso-server`）。
- `src/sso-client-web` 与仓库根 `sso-client-web` 是与后端 `sso-client-web` 同源的前端 SDK，随版本升级同步。
- 接入方若需把本项目作为统一登录入口，请保证登录页与 `sso-server` 同域或经统一 `/sso` 反代。

---

## 参与贡献

欢迎参与贡献！请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。

1. Fork 本仓库
2. 新建 `feat/xxx` 或 `fix/xxx` 分支
3. 提交代码并补充必要测试
4. 新建 Pull Request

---

## 许可证

本项目采用 [MIT License](LICENSE) 开源。

Copyright (c) 2026 sander
