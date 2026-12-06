#!/usr/bin/env bash
set -euo pipefail

# CraftDeck Host Auto-Updater
# Checks GitHub for new commits or a UI-triggered update, pulls, and rebuilds Docker cleanly.

export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:${PATH:-}"
HOME="${HOME:-$(getent passwd "$(id -un)" | cut -d: -f6)}"
export HOME

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

LOCK_FILE="/tmp/craftdeck-update-$(id -u).lock"
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  exit 0
fi

BRANCH="${GITHUB_BRANCH:-main}"
DATA_DIR="${HOME}/minecraft/data"
TRIGGER_FILE="${DATA_DIR}/.trigger-update"
STATUS_FILE="${DATA_DIR}/.update-status.json"
mkdir -p "$DATA_DIR"

log() {
  echo "[$(date -u +"%Y-%m-%d %H:%M:%S UTC")] $*"
}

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
  log "Not a git repository in ${SCRIPT_DIR}; skipping."
  write_status "error" "Directory is not a git repository"
  exit 0
fi

FORCE_TRIGGER=0
if [[ -f "$TRIGGER_FILE" ]] || [[ "${1:-}" == "--force" ]]; then
  FORCE_TRIGGER=1
  rm -f "$TRIGGER_FILE"
fi

if ! git fetch origin "$BRANCH" 2>&1; then
  log "ERROR: git fetch origin ${BRANCH} failed."
  write_status "error" "git fetch failed (check network or repo auth)"
  exit 1
fi

LOCAL_SHA="$(git rev-parse HEAD)"
REMOTE_SHA="$(git rev-parse "origin/${BRANCH}")"

if [[ "$LOCAL_SHA" == "$REMOTE_SHA" && "$FORCE_TRIGGER" -eq 0 ]]; then
  write_status "up-to-date" "Already on latest commit (${LOCAL_SHA:0:7})"
  exit 0
fi

log "Updating CraftDeck: ${LOCAL_SHA:0:7} -> ${REMOTE_SHA:0:7} (forced=${FORCE_TRIGGER})..."
write_status "updating" "Pulling ${REMOTE_SHA:0:7} and rebuilding Docker..."

# Reset tracked files cleanly (.env is gitignored so it stays intact)
git reset --hard "origin/${BRANCH}"
chmod +x "${SCRIPT_DIR}/update.sh" "${SCRIPT_DIR}/deploy.sh" 2>/dev/null || true

NEW_SHORT="$(git rev-parse --short HEAD)"
if [[ -f ".env" ]]; then
  if grep -q '^BUILD_COMMIT=' .env; then
    sed -i "s/^BUILD_COMMIT=.*/BUILD_COMMIT=${NEW_SHORT}/" .env
  else
    echo "BUILD_COMMIT=${NEW_SHORT}" >> .env
  fi
fi

if docker compose version >/dev/null 2>&1; then
  docker compose up -d --build
elif command -v docker-compose >/dev/null 2>&1; then
  docker-compose up -d --build
else
  log "ERROR: docker compose not found in PATH=${PATH}"
  write_status "error" "docker compose not found"
  exit 1
fi

docker image prune -f >/dev/null 2>&1 || true

write_status "updated" "Updated to ${NEW_SHORT}"
log "Update complete! Now running commit ${NEW_SHORT}."
