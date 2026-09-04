#!/usr/bin/env bash
#
# Nightly SQLite backup for Pink Card. The whole club's history is one file, so
# keep copies OFF the SD card (a dead card shouldn't lose a season).
#
# Needs sqlite3:  sudo apt install sqlite3
# Schedule it:  crontab -e
#   0 3 * * *  /home/pi/pink-card/deploy/backup-db.sh >> /home/pi/pink-card-backups/backup.log 2>&1
#
# The database path is read from backend/.env (DATABASE_PATH), falling back to
# the same default the app uses. It is NOT hardcoded here: this script once
# pointed at a filename the app had stopped using, and because sqlite3 happily
# creates an empty database for a path that does not exist, every backup
# "succeeded" while containing nothing. Hence the explicit checks below --
# a backup script that cannot fail loudly is worse than no backup script.
#
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND_DIR="$APP_DIR/backend"
DEST="${BACKUP_DEST:-$HOME/pink-card-backups}"
KEEP=14

# --- Resolve the database path the app actually uses -------------------------
DB_PATH="./data/partio.db"   # matches backend/src/config/env.ts default
ENV_FILE="$BACKEND_DIR/.env"
if [ -f "$ENV_FILE" ]; then
  FROM_ENV="$(grep -E '^[[:space:]]*DATABASE_PATH=' "$ENV_FILE" | tail -n 1 | cut -d= -f2- || true)"
  FROM_ENV="$(printf '%s' "$FROM_ENV" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/")"
  [ -n "$FROM_ENV" ] && DB_PATH="$FROM_ENV"
fi

case "$DB_PATH" in
  /*) DB="$DB_PATH" ;;                        # absolute
  *)  DB="$BACKEND_DIR/${DB_PATH#./}" ;;      # relative to backend/
esac

# --- Refuse to produce a worthless backup ------------------------------------
if [ ! -f "$DB" ]; then
  echo "$(date -Iseconds)  ERROR: database not found at $DB" >&2
  echo "  Check DATABASE_PATH in $ENV_FILE. Refusing to back up a missing file:" >&2
  echo "  sqlite3 would silently create an empty database and report success." >&2
  exit 1
fi

if [ ! -s "$DB" ]; then
  echo "$(date -Iseconds)  ERROR: database at $DB is empty (0 bytes)" >&2
  exit 1
fi

mkdir -p "$DEST"
STAMP="$(date +%Y%m%d-%H%M%S)"
OUT="$DEST/partio-$STAMP.db"

# Online backup (consistent even if the app is writing).
sqlite3 "$DB" ".backup '$OUT'"

# --- Verify what we just wrote is actually usable ----------------------------
if [ ! -s "$OUT" ]; then
  echo "$(date -Iseconds)  ERROR: backup at $OUT is empty" >&2
  exit 1
fi

INTEGRITY="$(sqlite3 "$OUT" 'PRAGMA integrity_check;' 2>&1 | head -n 1)"
if [ "$INTEGRITY" != "ok" ]; then
  echo "$(date -Iseconds)  ERROR: integrity check on $OUT returned: $INTEGRITY" >&2
  exit 1
fi

USERS="$(sqlite3 "$OUT" 'SELECT COUNT(*) FROM users;' 2>&1 | head -n 1)"

# Prune to the most recent $KEEP copies (both the current name and the old
# pinkcard-* one, so stale empties from the broken era get cleaned up too).
ls -1t "$DEST"/partio-*.db "$DEST"/pinkcard-*.db 2>/dev/null | tail -n +$((KEEP + 1)) | xargs -r rm -f

SIZE="$(du -h "$OUT" | cut -f1)"
echo "$(date -Iseconds)  backed up -> $OUT  ($SIZE, $USERS users)"
