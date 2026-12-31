#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEPLOY_ENV="$ROOT_DIR/deploy/.env"
BACKUP_DIR="/www/backup/bonbon-db"
KEEP_DAYS=14

if [ -f "$DEPLOY_ENV" ]; then
  set -a
  # shellcheck disable=SC1090
  source "$DEPLOY_ENV"
  set +a
fi

PG_USER="${POSTGRES_USER:-bonbon}"
PG_DB="${POSTGRES_DB:-bonbon_admin}"
STAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/bonbon_${STAMP}.sql.gz"

mkdir -p "$BACKUP_DIR"
docker exec bonbon-postgres pg_dump -U "$PG_USER" -d "$PG_DB" --no-owner --no-privileges | gzip > "$OUT_FILE"
find "$BACKUP_DIR" -name 'bonbon_*.sql.gz' -type f -mtime +"$KEEP_DAYS" -delete

echo "[backup] 已备份数据库到 ${OUT_FILE} ($(du -h "$OUT_FILE" | cut -f1))"
