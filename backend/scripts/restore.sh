#!/usr/bin/env bash
# =====================================================================
# restore.sh — กู้ฐานข้อมูล (+ รูปที่อัปโหลด) จากไฟล์ที่ backup.sh สร้าง (ดู DEPLOY.md หัวข้อ "ซ้อมกู้ข้อมูล")
# ---------------------------------------------------------------------
# ซ้อมกู้ (ไม่แตะข้อมูลจริง — กู้ลงฐานข้อมูลแยกชื่อ selene_restore_test แล้วนับแถวให้ดู):
#   ./backend/scripts/restore.sh --drill backups/selene-db-XXXX.dump [backups/selene-uploads-XXXX.tar.gz]
#
# กู้ของจริง (ทับข้อมูลปัจจุบันทั้งหมด! หยุด backend ระหว่างกู้ แล้วเปิดกลับให้เอง):
#   ./backend/scripts/restore.sh --yes backups/selene-db-XXXX.dump [backups/selene-uploads-XXXX.tar.gz]
#
# ใช้กับ docker-compose.yml ของโปรเจกต์ (ตัวแปร COMPOSE / DB_SERVICE / BACKEND_SERVICE / POSTGRES_USER / POSTGRES_DB
# เหมือน backup.sh) · ฐานข้อมูลแบบ managed: ใช้ pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" <ไฟล์> เอง
# =====================================================================
set -euo pipefail

COMPOSE="${COMPOSE:-docker compose}"
DB_SERVICE="${DB_SERVICE:-db}"
BACKEND_SERVICE="${BACKEND_SERVICE:-backend}"
PG_USER="${POSTGRES_USER:-selene}"
PG_DB="${POSTGRES_DB:-selene}"
DRILL_DB="${DRILL_DB:-selene_restore_test}"

log() { printf '[restore %s] %s\n' "$(date -u +%FT%TZ)" "$*"; }
die() { log "ERROR: $*" >&2; exit 1; }
usage() { sed -n '2,14p' "$0"; exit 2; }

MODE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --drill) MODE="drill"; shift ;;
    --yes) MODE="live"; shift ;;
    -h|--help) usage ;;
    --*) die "unknown option $1" ;;
    *) break ;;
  esac
done
[ -n "$MODE" ] || usage
DUMP="${1:-}"
UPLOADS="${2:-}"
[ -f "$DUMP" ] || die "database dump not found: $DUMP"
[ -z "$UPLOADS" ] || [ -f "$UPLOADS" ] || die "uploads archive not found: $UPLOADS"

# ---------- ตรวจ checksum ก่อน (ถ้ามี) ----------
for f in "$DUMP" ${UPLOADS:+"$UPLOADS"}; do
  if [ -f "$f.sha256" ]; then
    (cd "$(dirname "$f")" && sha256sum -c "$(basename "$f").sha256" > /dev/null) || die "checksum mismatch: $f"
    log "checksum ok: $(basename "$f")"
  else
    log "no checksum file for $(basename "$f") — skipping check"
  fi
done

psql_() { $COMPOSE exec -T "$DB_SERVICE" psql -v ON_ERROR_STOP=1 -U "$PG_USER" "$@"; }
TARGET="$PG_DB"
[ "$MODE" = "drill" ] && TARGET="$DRILL_DB"
[ "$TARGET" != "$PG_DB" ] || [ "$MODE" = "live" ] || die "refusing to touch the live database without --yes"

if [ "$MODE" = "live" ]; then
  log "stopping $BACKEND_SERVICE (no writes during restore)"
  $COMPOSE stop "$BACKEND_SERVICE"
  trap 'log "starting $BACKEND_SERVICE"; $COMPOSE start "$BACKEND_SERVICE" || true' EXIT
fi

# ---------- ฐานข้อมูล: ลบแล้วสร้างใหม่ทั้งก้อน แล้วกู้ ----------
log "recreating database $TARGET"
psql_ -d postgres -c "drop database if exists \"$TARGET\" with (force)"
psql_ -d postgres -c "create database \"$TARGET\" owner \"$PG_USER\""
log "restoring $(basename "$DUMP") → $TARGET"
$COMPOSE exec -T "$DB_SERVICE" pg_restore -U "$PG_USER" -d "$TARGET" --no-owner --no-privileges --exit-on-error < "$DUMP"

# ---------- ตรวจผล ----------
log "row counts in $TARGET:"
psql_ -d "$TARGET" -At -F ' ' -c "
  select 'users', count(*) from users union all
  select 'wallets', count(*) from wallets union all
  select 'ledger', count(*) from ledger union all
  select 'orders', count(*) from orders union all
  select 'payments', count(*) from payments union all
  select 'uploads', count(*) from uploads
  " | sed 's/^/    /'
psql_ -d "$TARGET" -At -c "select 'last migration: ' || max(id) from schema_migrations" | sed 's/^/    /'

# ---------- รูปที่อัปโหลด ----------
if [ -n "$UPLOADS" ]; then
  if [ "$MODE" = "drill" ]; then
    gzip -t "$UPLOADS" || die "uploads archive is corrupt"
    log "uploads archive ok: $(tar -tzf "$UPLOADS" | grep -vc '/$') file(s) (drill does not touch the live uploads volume)"
  else
    log "restoring uploads into the $BACKEND_SERVICE volume"
    $COMPOSE run --rm --no-deps -T --entrypoint sh "$BACKEND_SERVICE" -c 'find /app/uploads -mindepth 1 -delete && tar -xzf - -C /app/uploads' < "$UPLOADS"
  fi
fi

if [ "$MODE" = "drill" ]; then
  log "drill finished. Compare the counts above with Admin → System. Clean up with:"
  log "  $COMPOSE exec -T $DB_SERVICE psql -U $PG_USER -d postgres -c 'drop database \"$DRILL_DB\"'"
else
  log "restore finished — backend restarts now; check Admin → System and /api/health"
fi
