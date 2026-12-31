#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

COMPOSE_FILE="$ROOT_DIR/deploy/docker-compose.baota.yml"
DEPLOY_ENV="$ROOT_DIR/deploy/.env"

echo "==> [1/4] 拉取最新代码..."
git pull origin main

echo "==> [2/4] 重新构建前端 (dist/)..."
if command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
  NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
  if [ "$NODE_MAJOR" -ge 20 ]; then
    npm --registry=https://registry.npmmirror.com ci
    npm run build
  else
    docker run --rm -v "$ROOT_DIR:/work" -w /work node:20-slim \
      sh -c "npm config set registry https://registry.npmmirror.com && npm ci && npm run build"
  fi
else
  docker run --rm -v "$ROOT_DIR:/work" -w /work node:20-slim \
    sh -c "npm config set registry https://registry.npmmirror.com && npm ci && npm run build"
fi

echo "==> [3/4] 重建并重启后端容器（保留现有数据库数据）..."
docker compose --env-file "$DEPLOY_ENV" -f "$COMPOSE_FILE" up -d --build backend

echo "==> [4/4] 健康检查..."
for i in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:3001/api/health >/dev/null 2>&1; then
    curl -sS http://127.0.0.1:3001/api/health
    echo ""
    echo "更新完成！"
    exit 0
  fi
  sleep 2
done

echo "警告：更新后健康检查未通过，请查看日志: docker logs --tail 80 bonbon-backend"
exit 1
