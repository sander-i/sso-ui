#!/usr/bin/env bash
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 sander

# SSO-UI 一键部署脚本（Ubuntu + Nginx）
set -Eeuo pipefail
export LC_ALL=C

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd -- "$SCRIPT_DIR/../../.." && pwd)"

APP_NAME="sso-ui"
DEFAULT_PORT="8688"
DEFAULT_WEB_ROOT="/var/www/sso"
DEFAULT_NGINX_CONF="/etc/nginx/conf.d/sso.conf"
DEFAULT_BACKUP_DIR="/var/backups/sso-ui"
DEFAULT_API_HOST="127.0.0.1"
DEFAULT_API_PORT="6577"
DEFAULT_SSO_HOST="127.0.0.1"
DEFAULT_SSO_PORT="8443"
DEFAULT_PROFILE="pre"
# AM 内部接口令牌：仅在 nginx 侧注入 X-Internal-Token，绝不下发到前端产物
# 默认与 AM 侧的内部接口令牌保持一致；生产可用 --internal-token 覆盖
DEFAULT_INTERNAL_TOKEN="change-me-internal-token"

ACTION="install"
if (($#)) && [[ "$1" != -* ]]; then ACTION="$1"; shift; fi

DIST=""
PORT="$DEFAULT_PORT"
PORT_SET=0
SERVER_NAME="_"
WEB_ROOT="$DEFAULT_WEB_ROOT"
NGINX_CONF="$DEFAULT_NGINX_CONF"
BACKUP_DIR="$DEFAULT_BACKUP_DIR"
API_HOST="$DEFAULT_API_HOST"
API_PORT="$DEFAULT_API_PORT"
SSO_HOST="$DEFAULT_SSO_HOST"
SSO_PORT="$DEFAULT_SSO_PORT"
INTERNAL_TOKEN="${AM_INTERNAL_TOKEN:-$DEFAULT_INTERNAL_TOKEN}"
PROFILE="$DEFAULT_PROFILE"
BUILD=0
INSTALL_DEPS=0
NO_RELOAD=0
CHECK_BACKEND=1
AUTO_YES=0
PURGE=0

usage() {
  cat <<USAGE
SSO-UI 一键部署脚本（Ubuntu + Nginx）

用法:
  sudo -E ./deploy.sh <action> [options]
  # 或内联环境变量（sudo 默认 env_reset 会清除 AM_INTERNAL_TOKEN）
  sudo AM_INTERNAL_TOKEN=xxx ./deploy.sh <action> [options]

actions:
  install       安装/升级静态文件并加载 Nginx 配置（默认）
  start         恢复站点配置并 reload Nginx
  stop          禁用本站点配置并 reload Nginx（不停止整个 Nginx）
  restart       stop + start
  status        查看 Nginx、站点配置和 HTTP 状态
  uninstall     删除站点配置（默认保留静态文件和备份）
  help          显示帮助

options:
  --dist PATH           指定 dist 目录；默认项目根目录下的 dist
  --build               部署前执行 npm 构建
  --profile NAME        构建 profile，默认 ${DEFAULT_PROFILE}
  --port PORT           监听端口，默认 ${DEFAULT_PORT}
  --server-name NAME    Nginx server_name，默认 ${SERVER_NAME}
  --web-root PATH       站点根目录，默认 ${DEFAULT_WEB_ROOT}
  --nginx-conf PATH     Nginx 配置路径，默认 ${DEFAULT_NGINX_CONF}
  --backup-dir PATH     备份目录，默认 ${DEFAULT_BACKUP_DIR}
  --api-host HOST       AM 后端地址，默认 ${DEFAULT_API_HOST}
  --api-port PORT       AM 后端端口，默认 ${DEFAULT_API_PORT}
  --sso-host HOST       SSO 后端地址，默认 ${DEFAULT_SSO_HOST}
  --sso-port PORT       SSO 后端端口，默认 ${DEFAULT_SSO_PORT}
  --install-deps        使用 apt 安装 nginx/curl/nodejs/npm
  --internal-token T    AM 内部接口令牌（默认 ${DEFAULT_INTERNAL_TOKEN}，须与 AM 侧内部接口令牌一致），由 Nginx 注入 X-Internal-Token
  --no-reload           修改配置后不 reload
  --check-backend       安装前探活依赖后端（默认开启，不可达仅告警）
  --skip-backend-check  关闭后端探活
  --purge               卸载时同时删除静态文件和备份
  --yes                 卸载时跳过确认

示例:
  sudo AM_INTERNAL_TOKEN=xxx ./deploy.sh install --build --profile pre
  sudo -E ./deploy.sh install --internal-token xxx --port 8688
  sudo ./deploy.sh install --internal-token xxx --api-host sso.example.com --api-port 6577
  sudo ./deploy.sh status
  sudo ./deploy.sh uninstall --purge --yes

注意:
  内置令牌默认值与 AM 侧内部接口令牌默认值一致（change-me-internal-token）；
  生产环境应通过 --internal-token 或 sudo -E AM_INTERNAL_TOKEN=... 覆盖，两侧必须保持一致。
USAGE
}

fail() { echo "错误: $*" >&2; exit 1; }
info() { echo "==> $*"; }

# 带值选项统一校验：缺值时明确报错。不加校验时 `shift 2` 在 set -e 下会静默退出（退出码 1，无任何提示）。
need_value() {
  [[ -n "${2:-}" ]] || fail "选项 $1 缺少参数值"
  case "${2:-}" in
    --*|-y|-h) fail "选项 $1 缺少参数值（${2} 是另一个选项）" ;;
  esac
}

while (($#)); do
  case "$1" in
    --dist) need_value "$1" "${2:-}"; DIST="$2"; shift 2 ;;
    --build) BUILD=1; shift ;;
    --profile) need_value "$1" "${2:-}"; PROFILE="$2"; shift 2 ;;
    --port) need_value "$1" "${2:-}"; PORT="$2"; PORT_SET=1; shift 2 ;;
    --server-name) need_value "$1" "${2:-}"; SERVER_NAME="$2"; shift 2 ;;
    --web-root) need_value "$1" "${2:-}"; WEB_ROOT="$2"; shift 2 ;;
    --nginx-conf) need_value "$1" "${2:-}"; NGINX_CONF="$2"; shift 2 ;;
    --backup-dir) need_value "$1" "${2:-}"; BACKUP_DIR="$2"; shift 2 ;;
    --api-host) need_value "$1" "${2:-}"; API_HOST="$2"; shift 2 ;;
    --api-port) need_value "$1" "${2:-}"; API_PORT="$2"; shift 2 ;;
    --sso-host) need_value "$1" "${2:-}"; SSO_HOST="$2"; shift 2 ;;
    --sso-port) need_value "$1" "${2:-}"; SSO_PORT="$2"; shift 2 ;;
    --install-deps) INSTALL_DEPS=1; shift ;;
    --internal-token) need_value "$1" "${2:-}"; INTERNAL_TOKEN="$2"; shift 2 ;;
    --no-reload) NO_RELOAD=1; shift ;;
    --check-backend) CHECK_BACKEND=1; shift ;;
    --skip-backend-check) CHECK_BACKEND=0; shift ;;
    --purge) PURGE=1; shift ;;
    --yes|-y) AUTO_YES=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) fail "未知参数: $1（使用 --help 查看帮助）" ;;
  esac
done

require_root() {
  [[ "$(id -u)" == "0" ]] || fail "必须使用 root 运行（sudo ./deploy.sh ...）"
}

check_port() {
  [[ "$1" =~ ^[0-9]+$ ]] || fail "端口必须是数字: $1"
  ((10#$1 >= 1 && 10#$1 <= 65535)) || fail "端口超出范围: $1"
}

# server_name / host 会被写进 nginx 配置并以 root 加载：
# 含 ; { } 换行等字符可直接注入指令，必须先做白名单校验
check_token() {
  local label="$1" value="$2" pattern="$3"
  [[ "$value" =~ $pattern ]] || fail "${label} 含非法字符: ${value}"
}

# 令牌会以 "..." 形式写入 nginx 配置：双引号/反斜杠/反引号/美元符/分号/花括号/空白
# 都可能截断字符串或注入指令，其余字符（含 base64 的 + / =）必须放行
check_internal_token() {
  local value="$1"
  [[ -n "$value" ]] || fail "缺少 internal-token：请用 --internal-token 或环境变量 AM_INTERNAL_TOKEN 提供（sudo 下需 sudo -E 或 sudo AM_INTERNAL_TOKEN=... ./deploy.sh）"
  case "$value" in
    *[[:space:]]*|*'"'*|*'\'*|*'`'*|*'$'*|*';'*|*'{'*|*'}'*)
      fail "internal-token 含非法字符（会写入 nginx 配置）" ;;
  esac
}

# WEB_ROOT 直接拼进 nginx 的 root 指令且不加引号，必须限制为绝对路径并排除
# 空白、分号、花括号、引号、美元符、井号、反斜杠等可改变配置语义的字符
check_web_root() {
  local value="$1"
  [[ "$value" == /* ]] || fail "web-root 必须是绝对路径: ${value}"
  case "$value" in
    *[[:space:]]*|*';'*|*'{'*|*'}'*|*'"'*|*'$'*|*'#'*|*'\'*)
      fail "web-root 含非法字符（会写入 nginx 配置）: ${value}" ;;
  esac
}

validate_inputs() {
  check_token "server-name" "$SERVER_NAME" '^[A-Za-z0-9._*\-]+$'
  check_token "api-host" "$API_HOST" '^[A-Za-z0-9._\-]+$'
  check_token "sso-host" "$SSO_HOST" '^[A-Za-z0-9._\-]+$'
  check_web_root "$WEB_ROOT"
  check_internal_token "$INTERNAL_TOKEN"
}

# 只探活不阻断：前端可以先于后端部署，等后端起来后刷新即可
check_backend() {
  [[ "$CHECK_BACKEND" -eq 1 ]] || return 0
  local hp
  for hp in "${API_HOST}:${API_PORT}" "${SSO_HOST}:${SSO_PORT}"; do
    if ! (exec 3<>"/dev/tcp/${hp%:*}/${hp#*:}") 2>/dev/null; then
      info "警告：后端 ${hp} 不可达，前端已安装但接口会暂时失败"
      return 0
    fi
    exec 3>&-
  done
}

install_deps() {
  [[ "$INSTALL_DEPS" -eq 1 ]] || return 0
  command -v apt-get >/dev/null 2>&1 || fail "非 apt 系统，请手动安装 nginx、curl、nodejs、npm"
  info "安装依赖: nginx curl nodejs npm"
  apt-get update
  DEBIAN_FRONTEND=noninteractive apt-get install -y nginx curl ca-certificates nodejs npm
}

build_dist() {
  local npm_cmd
  command -v npm >/dev/null 2>&1 || fail "未找到 npm，无法构建；请安装 Node.js 18+ 或直接提供 --dist"
  if [[ -f "$PROJECT_ROOT/package-lock.json" ]]; then
    if [[ ! -d "$PROJECT_ROOT/node_modules" ]]; then
      info "安装前端依赖（npm ci）"
      (cd "$PROJECT_ROOT" && npm ci)
    fi
  else
    info "安装前端依赖（npm install）"
    (cd "$PROJECT_ROOT" && npm install)
  fi
  info "构建前端（npm run build:${PROFILE}）"
  (cd "$PROJECT_ROOT" && npm run "build:${PROFILE}")
}

resolve_dist() {
  if [[ -n "$DIST" ]]; then
    [[ -d "$DIST" ]] || fail "dist 目录不存在: $DIST"
  else
    DIST="$PROJECT_ROOT/dist"
    if [[ "$BUILD" -eq 1 || ! -d "$DIST" ]]; then
      build_dist
    fi
  fi
  [[ -f "$DIST/index.html" ]] || fail "dist 无效，缺少 index.html: $DIST"
}

web_user() {
  if id nginx >/dev/null 2>&1; then echo nginx
  elif id www-data >/dev/null 2>&1; then echo www-data
  else echo root; fi
}

backup_current() {
  local stamp dir
  stamp="$(date +%Y%m%d%H%M%S)"
  dir="$BACKUP_DIR/install_$stamp"
  mkdir -p "$dir"
  if [[ -d "$WEB_ROOT/dist" ]]; then
    info "备份当前静态文件到 $dir/dist"
    cp -a "$WEB_ROOT/dist" "$dir/dist"
  fi
  if [[ -f "$NGINX_CONF" ]]; then
    info "备份 Nginx 配置到 $dir/$(basename "$NGINX_CONF")"
    cp -a "$NGINX_CONF" "$dir/"
  fi
}

write_nginx_conf() {
  local tmp
  tmp="$(mktemp)"
  cat > "$tmp" <<NGINX
server {
    listen 127.0.0.1:${PORT};
    server_name ${SERVER_NAME};

    root ${WEB_ROOT}/dist;
    index index.html;
    client_max_body_size 20m;

    # 浏览器侧前缀仍是 /am/（前端产物里写死），上游 IAM 的 context-path 是 /iam：
    # proxy_pass 带 URI 时按前缀替换，/am/xxx -> /iam/xxx
    location ^~ /am/ {
        proxy_pass http://${API_HOST}:${API_PORT}/iam/;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        # 内部令牌在此注入：前端产物不再携带，避免随 SPA 公开
        proxy_set_header X-Internal-Token "${INTERNAL_TOKEN}";
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_connect_timeout 60s;
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
    }

    location ^~ /sso/ {
        proxy_pass http://${SSO_HOST}:${SSO_PORT}/;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_connect_timeout 60s;
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
    }

    # 运行时配置：部署后可直接编辑，必须禁用缓存
    location = /app-config.js {
        add_header Cache-Control "no-store";
        expires -1;
    }

    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff2|woff|ttf)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        try_files \$uri =404;
    }

    location / {
        try_files \$uri /index.html;
    }
}
NGINX
  install -d -m 0755 "$(dirname -- "$NGINX_CONF")"
  install -m 0644 "$tmp" "$NGINX_CONF.new"
  rm -f "$tmp"
  mv -f "$NGINX_CONF.new" "$NGINX_CONF"
}

reload_nginx() {
  if [[ "$NO_RELOAD" -eq 1 ]]; then
    info "已跳过 Nginx reload"
    return
  fi
  if ! nginx -t; then
    fail "Nginx 配置检查失败，请检查 $NGINX_CONF"
  fi
  systemctl enable nginx >/dev/null 2>&1 || true
  systemctl reload nginx 2>/dev/null || systemctl restart nginx
  info "Nginx 已 reload"
}

wait_http() {
  local i
  for i in $(seq 1 30); do
    if command -v curl >/dev/null 2>&1; then
      curl -fsS -o /dev/null --max-time 2 "http://127.0.0.1:${PORT}/" && return 0
    elif (exec 3<>"/dev/tcp/127.0.0.1/${PORT}") 2>/dev/null; then
      exec 3>&-
      return 0
    fi
    sleep 1
  done
  return 1
}

do_install() {
  require_root
  install_deps
  validate_inputs
  check_backend
  check_port "$PORT"
  check_port "$API_PORT"
  check_port "$SSO_PORT"
  command -v nginx >/dev/null 2>&1 || fail "未找到 nginx；可加 --install-deps 或手动安装"
  command -v systemctl >/dev/null 2>&1 || fail "未找到 systemctl"
  resolve_dist

  install -d -m 0755 "$WEB_ROOT" "$BACKUP_DIR"
  backup_current

  local owner newdir
  owner="$(web_user)"
  newdir="${WEB_ROOT}/dist.new.$$"
  rm -rf "$newdir"
  cp -a "$DIST" "$newdir"
  chown -R "$owner:$owner" "$newdir" 2>/dev/null || true
  chmod -R 0755 "$newdir"
  rm -rf "$WEB_ROOT/dist"
  mv "$newdir" "$WEB_ROOT/dist"

  write_nginx_conf
  reload_nginx

  if ! wait_http; then
    fail "端口 ${PORT} 未返回 HTTP 响应，请检查 nginx 与后端 ${API_HOST}:${API_PORT}/${SSO_HOST}:${SSO_PORT}"
  fi
  info "安装完成: ${WEB_ROOT}/dist -> http://<server>:${PORT}/"
}

load_installed_port() {
  local p
  [[ "$PORT_SET" -eq 1 ]] && return 0
  [[ -f "$NGINX_CONF" ]] || return 0
  p="$(sed -n 's/^[[:space:]]*listen[[:space:]][[:space:]]*\([0-9][0-9]*\).*/\1/p' "$NGINX_CONF" | head -n 1)"
  [[ -n "$p" ]] && PORT="$p"
}

do_stop() {
  require_root
  if [[ -f "$NGINX_CONF" ]]; then
    mv -f "$NGINX_CONF" "${NGINX_CONF}.disabled"
    info "站点配置已禁用: ${NGINX_CONF}.disabled"
    reload_nginx
  else
    info "站点配置未启用"
  fi
}

do_start() {
  require_root
  if [[ -f "${NGINX_CONF}.disabled" ]]; then
    mv -f "${NGINX_CONF}.disabled" "$NGINX_CONF"
    info "站点配置已恢复"
  fi
  load_installed_port
  [[ -f "$NGINX_CONF" ]] || fail "找不到站点配置: $NGINX_CONF，请先执行 install"
  systemctl start nginx 2>/dev/null || true
  reload_nginx
  wait_http || fail "端口 ${PORT} 未返回 HTTP 响应"
  info "站点已启动: http://<server>:${PORT}/"
}

do_restart() {
  require_root
  if [[ -f "${NGINX_CONF}.disabled" && ! -f "$NGINX_CONF" ]]; then
    mv -f "${NGINX_CONF}.disabled" "$NGINX_CONF"
  fi
  load_installed_port
  [[ -f "$NGINX_CONF" ]] || fail "找不到站点配置: $NGINX_CONF，请先执行 install"
  reload_nginx
  wait_http || fail "端口 ${PORT} 未返回 HTTP 响应"
  info "站点已重启: http://<server>:${PORT}/"
}

do_status() {
  load_installed_port
  echo "Nginx 服务: $(systemctl is-active nginx 2>/dev/null || echo unknown)"
  if [[ -f "$NGINX_CONF" ]]; then
    echo "站点配置: $NGINX_CONF（启用）"
  elif [[ -f "${NGINX_CONF}.disabled" ]]; then
    echo "站点配置: ${NGINX_CONF}.disabled（已禁用）"
  else
    echo "站点配置: 不存在"
  fi
  if command -v nginx >/dev/null 2>&1; then
    nginx -t 2>&1 | tail -n 2 || true
  fi
  if wait_http; then
    echo "HTTP ${PORT}: 正常"
  else
    echo "HTTP ${PORT}: 无响应"
  fi
}

# 校验待删除路径：必须是非系统关键目录的绝对路径，结果写入 $2 指定的变量
# 注意：不能用 $() 调用——subshell 里的 fail 只退出子 shell，校验失败会被吞掉
safe_path() {
  local p="$1" real
  [[ -n "$p" ]] || fail "待删除路径为空，已中止"
  [[ "$p" == /* ]] || fail "待删除路径必须是绝对路径: $p"
  # 规范化后再校验，避免 /var/www/am/.. 或重复斜杠绕过系统目录检查
  real="$(realpath -m -- "$p")"
  # Linux 下开头的 // 与 / 等价，需折叠后再比对，否则 //etc 会跳过下面的检查
  while [[ "$real" == //* ]]; do real="/${real#//}"; done
  case "$real" in
    /|/bin|/boot|/dev|/etc|/home|/lib|/lib64|/media|/mnt|/opt|/proc|/root|/run|/sbin|/srv|/sys|/tmp|/usr|/usr/local|/var|/var/lib|/var/log)
      fail "拒绝删除系统关键目录: $real" ;;
  esac
  [[ "${#real}" -ge 4 ]] || fail "拒绝删除不安全的路径: $real"
  printf -v "$2" '%s' "$real"
}

do_uninstall() {
  require_root
  # 所有校验先于确认和任何破坏性动作：--purge 直接 rm -rf，--web-root / 之类不能落到 rm
  local -a purge_paths=()
  local conf_real="" web_real="" bk_real=""
  if [[ "$PURGE" -eq 1 ]]; then
    safe_path "$WEB_ROOT" web_real
    safe_path "$BACKUP_DIR" bk_real
    purge_paths=("${web_real%/}/dist" "$bk_real")
  fi
  # 站点配置无论是否 --purge 都会被删除，同样先校验
  if [[ -f "$NGINX_CONF" ]]; then
    safe_path "$NGINX_CONF" conf_real
  fi

  if [[ "$AUTO_YES" -eq 0 ]]; then
    read -r -p "确认卸载 ${APP_NAME}？[y/N] " answer
    [[ "$answer" =~ ^[Yy]$ ]] || { echo "已取消"; exit 0; }
  fi
  if [[ -n "$conf_real" ]]; then
    local stamp
    stamp="$(date +%Y%m%d%H%M%S)"
    mkdir -p "$BACKUP_DIR"
    cp -a "$conf_real" "$BACKUP_DIR/nginx_uninstall_$stamp.conf"
    rm -f "$conf_real"
    info "已删除站点配置并备份到 $BACKUP_DIR/nginx_uninstall_$stamp.conf"
    reload_nginx
  fi
  if [[ "$PURGE" -eq 1 ]]; then
    info "删除静态文件和备份"
    rm -rf "${purge_paths[@]}"
  fi
  info "卸载完成"
}

case "$ACTION" in
  install) do_install ;;
  start) do_start ;;
  stop) do_stop ;;
  restart) do_restart ;;
  status) do_status ;;
  uninstall) do_uninstall ;;
  help|-h|--help) usage ;;
  *) fail "未知动作: $ACTION（使用 --help 查看帮助）" ;;
esac
