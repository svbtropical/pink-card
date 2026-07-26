#!/usr/bin/env bash
#
# Deploy Pink Card from your LAPTOP to the Raspberry Pi over Tailscale SSH.
# No git on the Pi — your working copy is streamed over and built there.
# (Native modules like argon2 / @libsql/client must be built on the Pi's CPU,
# which is why the build runs remotely rather than shipping node_modules.)
#
# Usage:
#   ./deploy.sh <user>@<pi-name>
#   e.g.  ./deploy.sh pi@raspberrypi
# or set the target once:
#   export PI=pi@raspberrypi   &&   ./deploy.sh
#
# Optional: REMOTE_DIR (default: pink-card) — folder in the Pi user's home.
#
set -euo pipefail
cd "$(dirname "$0")"

PI="${1:-${PI:-}}"
: "${PI:?Set the Pi SSH target: ./deploy.sh pi@raspberrypi (or export PI=...)}"
REMOTE_DIR="${REMOTE_DIR:-pink-card}"

# Things we never send: deps (wrong CPU arch), git, build output (rebuilt on the
# Pi), the Pi's own DB, and — critically — the Pi's own .env (so your laptop's
# dev secrets never overwrite the Pi's).
EXCLUDES=(
  node_modules .git .svelte-kit .vite
  frontend/build backend/dist backend/data backend/.env
  "Claude Designer" screenshots .planning .claude
)

echo "==> Sending source to ${PI}:~/${REMOTE_DIR}"
if command -v rsync >/dev/null 2>&1; then
  RSYNC_EXCLUDES=()
  for e in "${EXCLUDES[@]}"; do RSYNC_EXCLUDES+=(--exclude "$e"); done
  ssh "$PI" "mkdir -p ~/'$REMOTE_DIR'"
  rsync -az --delete -e ssh "${RSYNC_EXCLUDES[@]}" ./ "$PI:${REMOTE_DIR}/"
else
  echo "    (rsync not found — using tar over ssh)"
  TAR_EXCLUDES=()
  for e in "${EXCLUDES[@]}"; do TAR_EXCLUDES+=(--exclude="$e"); done
  tar czf - "${TAR_EXCLUDES[@]}" . | ssh "$PI" "mkdir -p ~/'$REMOTE_DIR' && tar xzf - -C ~/'$REMOTE_DIR'"
fi

echo "==> Building + migrating + restarting on the Pi"
ssh "$PI" "cd ~/'$REMOTE_DIR' && bash deploy/remote-build.sh"

echo "==> Deployed to ${PI}."
