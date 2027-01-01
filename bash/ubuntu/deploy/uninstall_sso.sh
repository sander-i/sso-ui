#!/usr/bin/env bash
# 兼容旧入口：转调 deploy.sh
set -Eeuo pipefail
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
exec "$SCRIPT_DIR/deploy.sh" uninstall "$@"
