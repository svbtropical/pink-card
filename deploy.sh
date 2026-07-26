#!/usr/bin/env bash
#
# Deploy Pink Card on the Raspberry Pi.
#
# Run this ON the Pi (native deps like argon2 / @libsql/client must be compiled
# on the Pi's CPU — never copy node_modules from your laptop):
#
#   ./deploy.sh
#
# ...or drive it from your laptop over Tailscale SSH:
#
#   ssh <user>@<pi-name> 'cd ~/pink-card && ./deploy.sh'
#
set -euo pipefail
cd "$(dirname "$0")"

echo "==> Pulling latest from git"
git pull --ff-only

echo "==> Frontend: install + build (static output)"
( cd frontend && npm ci --include=dev && npm run build )

echo "==> Backend: install + build + migrate"
mkdir -p backend/data
( cd backend && npm ci --include=dev && npm run build && npm run db:migrate )

echo "==> Restarting the pinkcard service"
sudo systemctl restart pinkcard

echo "==> Done. Recent status:"
sudo systemctl --no-pager status pinkcard | head -n 12
