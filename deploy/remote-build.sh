#!/usr/bin/env bash
#
# Runs ON the Pi (invoked by ../deploy.sh over SSH). Installs deps for the Pi's
# CPU, builds, migrates, and restarts the service. No git involved.
#
set -euo pipefail
cd "$(dirname "$0")/.."   # repo root on the Pi

# fnm-managed Node isn't on PATH for non-interactive SSH shells (~/.bashrc is
# skipped), so add the default version explicitly. Harmless with apt-installed
# Node (the dir just won't exist).
export PATH="$HOME/.local/share/fnm/aliases/default/bin:$PATH"

mkdir -p backend/data

echo "==> Frontend: install + build"
( cd frontend && npm ci --include=dev && npm run build )

echo "==> Backend: install + build"
( cd backend && npm ci --include=dev && npm run build )

# The app (and migrations) need backend/.env. On the very first deploy it won't
# exist yet — stop here with instructions rather than failing cryptically.
if [ ! -f backend/.env ]; then
  echo ""
  echo "!! backend/.env not found on the Pi."
  echo "   Code is now in place. Finish first-time setup:"
  echo "     cp backend/.env.example backend/.env  &&  nano backend/.env"
  echo "     sudo cp deploy/pinkcard.service /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now pinkcard"
  echo "   Then run ./deploy.sh from your laptop again."
  exit 0
fi

echo "==> Backend: migrate"
( cd backend && npm run db:migrate )

echo "==> Restarting service"
sudo systemctl restart pinkcard || echo "   (service not installed yet — see DEPLOY.md step 4)"
sudo systemctl --no-pager status pinkcard 2>/dev/null | head -n 8 || true
