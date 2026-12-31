#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

COMPOSE_FILE="$ROOT_DIR/deploy/docker-compose.baota.yml"
DEPLOY_ENV="$ROOT_DIR/deploy/.env"
SERVER_ENV="$ROOT_DIR/server/.env"

gen_secret() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex "$1"
  else
    head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'
  fi
}

echo "==> [1/5] 检查环境变量配置..."
if [ ! -f "$DEPLOY_ENV" ]; then
  PG_PASS="$(gen_secret 16)"
  cat > "$DEPLOY_ENV" <<EOF
POSTGRES_USER=bonbon
POSTGRES_PASSWORD=${PG_PASS}
POSTGRES_DB=bonbon_admin
EOF
  echo "已生成 $DEPLOY_ENV"
fi

# 读取数据库配置供初始化导库使用
set -a
# shellcheck disable=SC1090
source "$DEPLOY_ENV"
set +a

if [ ! -f "$SERVER_ENV" ]; then
  JWT_VAL="$(gen_secret 32)"
  cat > "$SERVER_ENV" <<EOF
PORT=3001
HOST=0.0.0.0
DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@127.0.0.1:5432/${POSTGRES_DB}?schema=public"
REDIS_URL="redis://127.0.0.1:6379"
JWT_SECRET="${JWT_VAL}"
CORS_ORIGIN="*"

# 可选：正式上线建议配置阿里云 OSS（或腾讯云 COS）以节省服务器带宽
# OSS_ACCESS_KEY_ID=""
# OSS_ACCESS_KEY_SECRET=""
# OSS_BUCKET=""
# OSS_REGION="oss-cn-hangzhou"
# OSS_PUBLIC_BASE_URL=""
# OSS_PREFIX=""

# COS_SECRET_ID=""
# COS_SECRET_KEY=""
# COS_BUCKET=""
# COS_REGION="ap-shanghai"
# COS_PUBLIC_BASE_URL=""
# COS_PREFIX=""
EOF
  echo "已生成 $SERVER_ENV"
fi

mkdir -p "$ROOT_DIR/server/uploads/patrol" \
         "$ROOT_DIR/server/uploads/videos" \
         "$ROOT_DIR/server/uploads/courses" \
         "$ROOT_DIR/server/uploads/drawings"

build_frontend() {
  echo "==> [2/5] 构建前端静态产物 (dist/)..."
  if command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
    NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
    if [ "$NODE_MAJOR" -ge 20 ]; then
      npm --registry=https://registry.npmmirror.com ci
      npm run build
      return
    fi
  fi
  echo "本机未检测到 Node 20+，自动使用 Docker node:20-slim 构建前端..."
  docker run --rm \
    -v "$ROOT_DIR:/work" \
    -w /work \
    node:20-slim \
    sh -c "npm config set registry https://registry.npmmirror.com && npm ci && npm run build"
}

build_frontend

echo "==> [3/5] 启动 PostgreSQL / Redis / Fastify 后端容器..."
docker compose --env-file "$DEPLOY_ENV" -f "$COMPOSE_FILE" up -d --build

echo "==> [4/5] 等待数据库就绪并检查是否需要首次导入快照..."
for i in $(seq 1 30); do
  if docker exec bonbon-postgres pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

SNAPSHOT="$ROOT_DIR/server/prisma/dev-snapshot.sql"
if [ -f "$SNAPSHOT" ]; then
  STORE_COUNT="$(docker exec bonbon-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "SELECT count(*) FROM stores;" 2>/dev/null | tr -d '[:space:]' || echo "")"
  USER_COUNT="$(docker exec bonbon-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "SELECT count(*) FROM sys_users;" 2>/dev/null | tr -d '[:space:]' || echo "")"
  if [ "${STORE_COUNT:-0}" = "0" ] && [ "${USER_COUNT:-0}" = "0" ]; then
    echo "检测到空数据库，正在首次导入 $SNAPSHOT ..."
    docker exec -i bonbon-postgres psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" < "$SNAPSHOT"
    echo "快照导入完成，重启后端以同步迁移..."
    docker compose --env-file "$DEPLOY_ENV" -f "$COMPOSE_FILE" restart backend
  else
    echo "数据库已有数据 (stores=${STORE_COUNT:-?}, sys_users=${USER_COUNT:-?})，跳过首次快照导入。"
  fi
fi

echo "==> [5/5] 健康检查..."
for i in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:3001/api/health >/dev/null 2>&1; then
    echo "后端已就绪："
    curl -sS http://127.0.0.1:3001/api/health
    echo ""
    echo "初始化完成！请到宝塔面板将网站根目录设为: $ROOT_DIR/dist，并粘贴 deploy/baota-nginx.conf 中的配置。"
    exit 0
  fi
  sleep 2
done

echo "警告：后端健康检查暂未通过，请执行以下命令查看日志："
echo "  docker logs --tail 80 bonbon-backend"
exit 1
