#!/usr/bin/env bash
#
# Nightly SQLite backup for Pink Card. The whole club's history is one file, so
# keep copies OFF the SD card (a dead card shouldn't lose a season).
#
# Needs sqlite3:  sudo apt install sqlite3
# Schedule it (edit paths first):  crontab -e
#   0 3 * * *  /home/pi/pink-card/deploy/backup-db.sh >> /home/pi/pink-card-backups/backup.log 2>&1
#
set -euo pipefail

DB="/home/pi/pink-card/backend/data/pinkcard.db"
DEST="/home/pi/pink-card-backups"
KEEP=14

mkdir -p "$DEST"
STAMP="$(date +%Y%m%d-%H%M%S)"

# Online backup (consistent even if the app is writing).
sqlite3 "$DB" ".backup '$DEST/pinkcard-$STAMP.db'"

# Prune to the most recent $KEEP copies.
ls -1t "$DEST"/pinkcard-*.db 2>/dev/null | tail -n +$((KEEP + 1)) | xargs -r rm -f

echo "$(date -Iseconds)  backed up -> $DEST/pinkcard-$STAMP.db"
