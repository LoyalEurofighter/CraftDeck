#!/usr/bin/env bash
set -euo pipefail

# CraftDeck Easy Deployer (Local or Remote over SSH) + Auto-Updater Installer
# Usage:
#   Local on server:       ./deploy.sh
#   Remote via SSH:        ./deploy.sh user@your-server-ip
#   Remote custom port:    SSH_PORT=2222 ./deploy.sh user@your-server-ip

PANEL_PORT="${PANEL_PORT:-4040}"
SSH_PORT="${SSH_PORT:-22}"
AUTO_UPDATE_MINUTES="${AUTO_UPDATE_MINUTES:-5}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ "${1:-}" != "" ]]; then
  TARGET="$1"
  REMOTE_DIR="~/craftdeck"
  echo "==> Deploying CraftDeck to ${TARGET} (SSH port ${SSH_PORT})..."

  ssh -p "$SSH_PORT" "$TARGET" "mkdir -p ${REMOTE_DIR}"

  if command -v rsync >/dev/null 2>&1; then
    rsync -az --delete \
      --exclude 'node_modules' \
      --exclude 'backend/node_modules' \
      --exclude 'frontend/node_modules' \
      --exclude 'frontend/dist' \
      --exclude '.env' \
      -e "ssh -p ${SSH_PORT}" \
      "${SCRIPT_DIR}/" "${TARGET}:${REMOTE_DIR}/"
  else
    tar --exclude='node_modules' --exclude='frontend/dist' --exclude='.env' -czf - -C "${SCRIPT_DIR}" . \
      | ssh -p "$SSH_PORT" "$TARGET" "tar -xzf - -C ${REMOTE_DIR}"
  fi

  ssh -t -p "$SSH_PORT" "$TARGET" "cd ${REMOTE_DIR} && PANEL_PORT=${PANEL_PORT} bash ./deploy.sh"
  exit 0
fi

echo "==> Setting up CraftDeck on $(hostname)..."

if ! command -v docker >/dev/null 2>&1; then
  echo "ERROR: Docker is not installed. Install it first with:"
  echo "  curl -fsSL https://get.docker.com | sh && sudo usermod -aG docker \$USER"
  exit 1
fi

HOST_HOME="$HOME"
PUID="$(id -u)"
PGID="$(id -g)"
TZ_VAL="$(cat /etc/timezone 2>/dev/null || echo UTC)"
COMMIT_SHA="$(git -C "$SCRIPT_DIR" rev-parse --short HEAD 2>/dev/null || echo unknown)"
REPO_SLUG="loyaleurofighter/craftdeck"
if ORIGIN_URL="$(git -C "$SCRIPT_DIR" remote get-url origin 2>/dev/null)"; then
  PARSED="$(echo "$ORIGIN_URL" | sed -E 's#^(https?://github\.com/|git@github\.com:)##; s#\.git$##')"
  [[ -n "$PARSED" ]] && REPO_SLUG="$PARSED"
fi

# Create home-folder directories owned by the current user
mkdir -p "${HOST_HOME}/minecraft/servers" \
         "${HOST_HOME}/minecraft/backups" \
         "${HOST_HOME}/minecraft/data"

cat > "${SCRIPT_DIR}/.env" <<EOF
PANEL_PORT=${PANEL_PORT}
PUID=${PUID}
PGID=${PGID}
HOST_HOME=${HOST_HOME}
GITHUB_REPO=${REPO_SLUG}
GITHUB_BRANCH=main
BUILD_COMMIT=${COMMIT_SHA}
TZ=${TZ_VAL}
EOF

chmod +x "${SCRIPT_DIR}/update.sh"

# Install automatic background updater via cron (checks GitHub every 5 minutes)
if command -v crontab >/dev/null 2>&1; then
  CRON_LINE="*/${AUTO_UPDATE_MINUTES} * * * * ${SCRIPT_DIR}/update.sh >> ${HOST_HOME}/minecraft/data/updater.log 2>&1"
  (crontab -l 2>/dev/null | grep -v "${SCRIPT_DIR}/update.sh" || true; echo "$CRON_LINE") | crontab -
  echo "==> Auto-updater enabled (checks GitHub every ${AUTO_UPDATE_MINUTES} min)"
else
  echo "==> Note: crontab not found; you can run ./update.sh manually or install cron."
fi

echo "==> Wrote .env (HOME=${HOST_HOME}, UID=${PUID}, GID=${PGID}, PORT=${PANEL_PORT}, COMMIT=${COMMIT_SHA})"
echo "==> Building and starting CraftDeck container..."
cd "${SCRIPT_DIR}"
docker compose up -d --build

IP_ADDR="$(hostname -I 2>/dev/null | awk '{print $1}')"
echo ""
echo "======================================================"
echo " CraftDeck is running!"
echo " Web Panel:      http://${IP_ADDR:-localhost}:${PANEL_PORT}"
echo " Servers Folder: ${HOST_HOME}/minecraft/servers"
echo " Backups Folder: ${HOST_HOME}/minecraft/backups (changeable in UI)"
echo " Auto-Updater:   Active (every ${AUTO_UPDATE_MINUTES} min from ${REPO_SLUG})"
echo "======================================================"
