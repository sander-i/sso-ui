# sso-ui

> SSO unified authentication frontend — a Vue 3 + Vite + Element Plus login page, application management console, and OAuth2/OIDC authorization portal.

## Introduction

**sso-ui** is the **authentication frontend portal** of the cross-domain single sign-on system (**sso**). It is deployed alongside the backend `sso-server` (by default serving pages on `:8688`, while `sso-server` serves APIs on `:8443`, reverse-proxied under the `/sso` prefix). It provides:

- **Unified login page**: account/password login, registration, "remember me", OAuth2 authorization-code redirect, and multi-client (Web / native App) login pages.
- **Application management console**: register, query, edit, delete clients, reset secrets, view the integration guide, and download the SDK bundle.
- **OAuth2 authorization portal**: platform consent page, 403 unauthorized, 404 and other supporting pages.
- **Theming & UX**: light/dark/auto/holiday themes, a login-state watchdog, and login-page style & feature customization.

The frontend integrates with the backend SDK contract through the bundled `sso-client-web` package (`createSsoAuth` / `createSsoLogin`, etc.). Native clients (Android/iOS/macOS) reuse the same login-page styling.

---

## Technology Stack

| Category | Choice |
| --- | --- |
| Framework | Vue 3.4 + Vite 5 + TypeScript 5.9 |
| UI | Element Plus 2.7 + @element-plus/icons |
| Routing | vue-router 4.4 (history mode) |
| HTTP | axios 1.7 (unified wrapper `@/request`) |
| Cookie | js-cookie 3 / vue-cookies |
| Bigint | json-bigint (large ID precision protection) |
| Package mgr | pnpm (with workspace config) |

---

## Directory Structure

```
sso-ui/
├── .env / .env.dev / .env.sit / .env.pre / .env.pro   # multi-environment config
├── vite.config.ts                # Vite config (port 8688, /sso proxy to sso-server)
├── nginx/sso.conf                # production Nginx proxy & security headers
├── bash/ubuntu/deploy/           # Linux deploy scripts (install/uninstall)
├── src/
│   ├── App.vue                   # root: init theme + start login-state watchdog
│   ├── main.ts                   # entry
│   ├── router/index.ts           # routes & global guard
│   ├── views/                    # pages: login / app-login / home / apps / oauth-consent / unauthorized / not-found
│   ├── request/apis/            # API wrappers: kisso(html5) / oauth(clients,consent) / social(providers)
│   ├── sso-client-web/           # bundled SSO frontend SDK (auth / login / guard / http / heartbeat ...)
│   ├── store/cookies.ts          # cookie state
│   ├── themes/                   # themes: light/dark/auto/holiday (themeStore / resolve / holidays)
│   ├── utils/                    # auth-watchdog (logout watchdog), cookies, resolutionHandler
│   └── assets / static / css     # icons, login backgrounds, theme variables
└── sso-client-web/               # standalone SDK copy (synced with the sso repo)
```

---

## Features & Implementation

### 1. Unified login & registration

- `views/login.vue`: account/password login (`POST /sso/kisso/token/login`), registration (`POST /sso/register`), and "remember me" (extends the backend cookie lifetime).
- **In-site popup login** (sso-client-web v1.2.0): `createSsoLogin` performs a same-site XHR login against SSO to establish the session without a full page jump; falls back to "proceed to unified login (new page)" on failure.
- **Post-login redirect**: prefers `redirect` (the `/oauth/authorize` auth URL carried by the OAuth2 client, normalized to same-origin to avoid cross-origin fallback), then the legacy `recover` callback; otherwise returns to the home page.

### 2. Multi-client login page (native App)

- `views/app-login.vue`: the native-side login page for Android/iOS/macOS. It reads `client_id` from the redirect link and calls `GET /sso/oauth/customization` to fetch that app's **login-page style customization** (background image / icon / title / input placeholder / card opacity / alignment). On API failure it silently degrades to defaults without blocking login.

### 3. Application management console

- `views/home.vue` + `views/apps/index.vue`: show the connected-clients list and a welcome dashboard.
- Client CRUD: `GET/POST/PUT/DELETE /sso/admin/clients`; secret reset `POST /sso/admin/clients/{id}/secret`.
- **Integration guide** `GET /sso/admin/clients/{id}/guide`: returns the backend pom snippet, yml config, nginx config, frontend/backend integration steps (with real secrets), and SDK version.
- **SDK bundle download**: supports full / conf-web / conf / web packaging granularities (zip).

### 4. Platform consent

- `views/oauth-consent.vue`: backs `POST /sso/oauth/consent/decision`; shows the authorization scope the first time a user logs into a platform app, then redirects back after allow / deny.

### 5. Theme system

- `themes/` provides **Light / Dark / Auto / Holiday** themes:
  - `resolve.ts`: switches light/dark automatically by time of day (day = 06:00-18:00).
  - `holidays.ts`: automatically applies a festival theme for National Day (Oct 1-7) and Mid-Autumn Festival (approx. lunar Sep 15 - Oct 5), and pushes a greeting notification only once per holiday (deduplicated via localStorage).
  - `themeStore.ts`: single source of truth for theme state (`pref` / `resolved`), persisted to `localStorage['sso-theme']`.
- `ThemeControl.vue`: manual switch entry (auto / light-dark / festival skins / timezone), shown and locked based on platform customization `capabilities`; `initTheme()` runs when `App.vue` mounts.

### 6. Login-state watchdog (global logout awareness)

- `utils/auth-watchdog.ts`: `startAuthWatchdog()` runs on `App.vue` mount, periodically verifying the SSO session (`GET /sso/kisso/token/verify`). When the SSO-side session becomes invalid (e.g. another client triggered global logout), it pulls sso-ui itself back to the login page, keeping every client's logout in sync.

### 7. Login-page customization

- `GET /sso/oauth/customization` (no login required) returns three segments `{ web, android, features }`:
  - `web`: Web login-page style; `android`: native-side style; `features.allowRegister`: whether registration is open; `features.heartbeatIntervalSeconds`: heartbeat interval (read by the frontend SDK for keep-alive).

### 8. Routing & guards

- `router/index.ts`: routes for `/`, `/login`, `/404`, `/unauthorized`, etc.; unmatched routes redirect to `/notFound`.
- Authorization is enforced collaboratively by the backend SDK and the frontend `sso-client-web` route guard (see the SDK section below).

---

## Main APIs (under the /sso proxy prefix)

| Endpoint | Description |
| --- | --- |
| POST /sso/kisso/token/login | account/password login |
| GET  /sso/kisso/token/verify | verify login state |
| PUT  /sso/kisso/token/renewal | renew token |
| DELETE /sso/kisso/token/logout | logout |
| GET  /sso/kisso/token/analysis | parse token |
| POST /sso/register | self-service registration |
| GET  /sso/oauth/customization | login-page customization |
| POST /sso/oauth/consent/decision | platform consent |
| GET/POST/PUT/DELETE /sso/admin/clients | client management |
| GET  /sso/admin/clients/{id}/guide | integration guide |

> The full OAuth2/OIDC endpoints (authorize / token / userinfo / jwks / logout, etc.) are provided by `sso-server`; see the backend repo `sso/README.md` for details.

---

## Local Development

```bash
pnpm install            # install deps (or npm install)
pnpm dev                # dev mode (vite --mode dev, port 8688)
# other environments: pnpm sit / pre / pro
```

Vite proxies the `VITE_API_SSO_BASE` prefix from `.env` to `VITE_API_SSO_URL` (pointing at sso-server, e.g. `http://localhost:8443`) so development needs no CORS.


## Production Build

```bash
pnpm build:dev          # build the dev artifact (also sit/pre/pro)
# output is static assets, served via nginx/sso.conf proxying to sso-server
```

Nginx (`nginx/sso.conf`):
- long-term caching for static assets (`js|css|png|...` 1 year immutable), no-cache for HTML;
- `/sso` prefix proxied to sso-server (with WebSocket upgrade and long timeouts);
- security headers: `X-Frame-Options`, `X-Content-Type-Options`, `X-XSS-Protection`, `Referrer-Policy`.

## Deployment

- `bash/ubuntu/deploy/install_sso.sh`: Linux deployment (systemd / reverse proxy / log rotation, see the sibling sso repo); `uninstall_sso.sh` for removal.
- The frontend is pure static output, best served by Nginx; the backend API must share the same origin as sso-ui or be proxied under a unified `/sso` prefix to avoid cross-site cookie restrictions.

---

## Environment Variables

| Variable | Description |
| --- | --- |
| VITE_API_SSO_BASE | path prefix the frontend uses for SSO APIs (e.g. `/sso`) |
| VITE_API_SSO_URL | dev proxy target (sso-server address, e.g. `http://localhost:8443`) |
| VITE_SSO_LOGIN_ENDPOINT | in-site popup login endpoint (default `${host}:8443/kisso/token/login`) |
| VITE_ENV | build environment flag (disables sourcemap when pro) |

---

## Relationship with the sso backend

- This repo is the **frontend portal**; authentication/authorization/token logic lives entirely in the backend `sso` (`sso-server`).
- `src/sso-client-web` and the root `sso-client-web` are the frontend SDK synced with the backend `sso-client-web`; upgrade them together on SDK releases.
- If a client uses this project as the unified login entry, keep the login page same-origin with `sso-server` or proxied under a unified `/sso` prefix.

---

## License

See the repository LICENSE file.
