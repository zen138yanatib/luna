#!/usr/bin/env bash
# =====================================================================
# backup.sh — สำรองฐานข้อมูล PostgreSQL + รูปที่ผู้ใช้อัปโหลด (ดูขั้นตอนเต็มใน DEPLOY.md)
# ---------------------------------------------------------------------
#   ./backend/scripts/backup.sh                  # รันจากโฟลเดอร์ที่มี docker-compose.yml
#
# ได้ไฟล์ใน $BACKUP_DIR (ค่าเริ่มต้น ./backups):
#   selene-db-<เวลา UTC>.dump          pg_dump แบบ custom format (บีบอัดในตัว -Z6) → กู้ด้วย pg_restore
#   selene-uploads-<เวลา UTC>.tar.gz   รูปทั้งหมดใน /app/uploads
#   *.sha256                           checksum ไว้ตรวจว่าไฟล์ไม่เสียก่อนกู้
# ไฟล์ที่เก่ากว่า KEEP_DAYS วันถูกลบอัตโนมัติ · เขียนเป็น .partial ก่อน สำเร็จแล้วค่อยเปลี่ยนชื่อ (ไม่มีไฟล์ครึ่ง ๆ กลาง ๆ)
#
# ตัวแปร (ไม่ต้องตั้งถ้าใช้ docker-compose.yml ของโปรเจกต์):
#   BACKUP_MODE=compose|url   compose (ค่าเริ่มต้น) = สั่งผ่าน docker compose exec
#                             url = ใช้ pg_dump ในเครื่องกับ DATABASE_URL (เช่น ฐานข้อมูลแบบ managed)
#   BACKUP_DIR=./backups  KEEP_DAYS=14
#   COMPOSE="docker compose"  DB_SERVICE=db  BACKEND_SERVICE=backend  POSTGRES_USER=selene  POSTGRES_DB=selene
#   DATABASE_URL=...          (โหมด url)
#   UPLOAD_DIR=/path/uploads  (โหมด url — ไม่ตั้ง = ข้ามการสำรองรูป)
#   BACKUP_HOOK=/path/script  รันหลังสำรองเสร็จ: "$BACKUP_HOOK" <ไฟล์ db> <ไฟล์ uploads> (เช่น ส่งขึ้น S3)
#
# cron (ทุกวัน 03:15):
#   15 3 * * * cd /srv/selene && ./backend/scripts/backup.sh >> /var/log/selene-backup.log 2>&1
# =====================================================================
set -euo pipefail

MODE="${BACKUP_MODE:-compose}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
COMPOSE="${COMPOSE:-docker compose}"
DB_SERVICE="${DB_SERVICE:-db}"
BACKEND_SERVICE="${BACKEND_SERVICE:-backend}"
PG_USER="${POSTGRES_USER:-selene}"
PG_DB="${POSTGRES_DB:-selene}"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DB_FILE="$BACKUP_DIR/selene-db-$STAMP.dump"
UP_FILE="$BACKUP_DIR/selene-uploads-$STAMP.tar.gz"

log() { printf '[backup %s] %s\n' "$(date -u +%FT%TZ)" "$*"; }
die() { log "ERROR: $*" >&2; exit 1; }

umask 077 # ไฟล์สำรองมีข้อมูลผู้ใช้ทั้งหมด — อ่านได้เฉพาะเจ้าของ
mkdir -p "$BACKUP_DIR"
trap 'rm -f "$DB_FILE.partial" "$UP_FILE.partial"' EXIT

# ---------- 1) ฐานข้อมูล ----------
log "dumping database ($MODE) → $DB_FILE"
case "$MODE" in
  compose)
    $COMPOSE exec -T "$DB_SERVICE" pg_dump -U "$PG_USER" -d "$PG_DB" --format=custom --compress=6 --no-owner --no-privileges > "$DB_FILE.partial"
    # ตรวจว่าอ่านกลับได้จริง (ไฟล์ไม่เสีย) ก่อนนับว่าสำเร็จ
    $COMPOSE exec -T "$DB_SERVICE" pg_restore --list < "$DB_FILE.partial" > /dev/null || die "dump verification failed"
    ;;
  url)
    : "${DATABASE_URL:?DATABASE_URL is required when BACKUP_MODE=url}"
    pg_dump --format=custom --compress=6 --no-owner --no-privileges --dbname="$DATABASE_URL" > "$DB_FILE.partial"
    pg_restore --list "$DB_FILE.partial" > /dev/null || die "dump verification failed"
    ;;
  *) die "unknown BACKUP_MODE=$MODE (use compose or url)" ;;
esac
[ -s "$DB_FILE.partial" ] || die "database dump is empty"
mv "$DB_FILE.partial" "$DB_FILE"

# ---------- 2) รูปที่อัปโหลด ----------
case "$MODE" in
  compose)
    log "archiving uploads → $UP_FILE"
    $COMPOSE exec -T "$BACKEND_SERVICE" tar -czf - -C /app/uploads . > "$UP_FILE.partial"
    ;;
  url)
    if [ -n "${UPLOAD_DIR:-}" ]; then
      log "archiving uploads from $UPLOAD_DIR → $UP_FILE"
      tar -czf "$UP_FILE.partial" -C "$UPLOAD_DIR" .
    else
      log "UPLOAD_DIR not set — skipping uploads"
    fi
    ;;
esac
if [ -f "$UP_FILE.partial" ]; then
  gzip -t "$UP_FILE.partial" || die "uploads archive is corrupt"
  mv "$UP_FILE.partial" "$UP_FILE"
else
  UP_FILE=""
fi

# ---------- 3) checksum ----------
for f in "$DB_FILE" ${UP_FILE:+"$UP_FILE"}; do
  (cd "$(dirname "$f")" && sha256sum "$(basename "$f")" > "$(basename "$f").sha256")
done
log "done: $(du -h "$DB_FILE" | cut -f1) db${UP_FILE:+, $(du -h "$UP_FILE" | cut -f1) uploads}"

# ---------- 4) ลบของเก่า ----------
find "$BACKUP_DIR" -maxdepth 1 -type f -name 'selene-*' -mtime "+$KEEP_DAYS" -print -delete | sed 's/^/[backup] removed old /' || true

# ---------- 5) ส่งออกนอกเครื่อง (แนะนำมาก — ดิสก์พัง = สำรองในเครื่องหายไปด้วย) ----------
if [ -n "${BACKUP_HOOK:-}" ]; then
  log "running BACKUP_HOOK"
  "$BACKUP_HOOK" "$DB_FILE" "${UP_FILE:-}"
fi
# ตัวอย่าง (เลือกแบบใดแบบหนึ่ง แล้วเอา # ออก หรือย้ายไปไว้ในสคริปต์ BACKUP_HOOK):
# rclone copy "$DB_FILE" remote:selene-backups/ && rclone copy "$UP_FILE" remote:selene-backups/
# aws s3 cp "$DB_FILE" "s3://my-bucket/selene/$(basename "$DB_FILE")" --storage-class STANDARD_IA
# aws s3 cp "$UP_FILE" "s3://my-bucket/selene/$(basename "$UP_FILE")" --storage-class STANDARD_IA
