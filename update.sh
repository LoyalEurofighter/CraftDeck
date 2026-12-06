#!/usr/bin/env bash
set -euo pipefail

# CraftDeck Host Auto-Updater
# Runs automatically via cron (installed by deploy.sh) or manually via ./update.sh
# Checks GitHub for new commits or a UI-triggered update, pulls, and rebuilds Docker cleanly.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

LOCK_FILE="/tmp/craftdeck-update.lock"
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  exit 0
fi

BRANCH="${GITHUB_BRANCH:-main}"
DATA_DIR="${HOME}/minecraft/data"
TRIGGER_FILE="${DATA_DIR}/.trigger-update"
STATUS_FILE="${DATA_DIR}/.update-status.json"
mkdir -p "$DATA_DIR"

write_status() {
  local state="$1"
  local msg="$2"
  local commit
  commit="$(git rev-parse --short HEAD 2>/dev/null || echo unknown)"
  cat > "$STATUS_FILE" <<EOF
{
  "state": "${state}",
  "message": "${msg}",
  "currentCommit": "${commit}",
  "lastCheckedAt": "$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
}
EOF
}

if [[ ! -d ".git" ]]; then
  write_status "idle" "Not a git repository; skipping git pull"
  exit 0
fi

FORCE_TRIGGER=0
if [[ -f "$TRIGGER_FILE" ]] || [[ "${1:-}" == "--force" ]]; then
  FORCE_TRIGGER=1
  rm -f "$TRIGGER_FILE"
fi

git fetch origin "$BRANCH" --quiet 2>/dev/null || {
  write_status "error" "git fetch failed"
  exit 1
}

LOCAL_SHA="$(git rev-parse HEAD)"
REMOTE_SHA="$(git rev-parse "origin/${BRANCH}")"

if [[ "$LOCAL_SHA" == "$REMOTE_SHA" && "$FORCE_TRIGGER" -eq 0 ]]; then
  write_status "up-to-date" "Already on latest commit"
  exit 0
fi

echo "[CraftDeck Updater] Updating ${LOCAL_SHA:0:7} -> ${REMOTE_SHA:0:7}..."
write_status "updating" "Pulling and rebuilding container..."

git pull --ff-only origin "$BRANCH"

NEW_SHORT="$(git rev-parse --short HEAD)"
if [[ -f ".env" ]]; then
  if grep -q '^BUILD_COMMIT=' .env; then
    sed -i "s/^BUILD_COMMIT=.*/BUILD_COMMIT=${NEW_SHORT}/" .env
  else
    echo "BUILD_COMMIT=${NEW_SHORT}" >> .env
  fi
fi

docker compose up -d --build
docker image prune -f >/dev/null 2>&1 || true

write_status "updated" "Updated to ${NEW_SHORT}"
echo "[CraftDeck Updater] Done! Running commit ${NEW_SHORT}."
