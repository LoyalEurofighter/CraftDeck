# CraftDeck — Modern Docker Minecraft Server Panel

A clean, fast, Docker-based Minecraft server controller built as a modern alternative to Crafty Controller.

## Highlights

- **Home Folder Storage (never `/root` or `/var`)**: All server files are stored in `~/minecraft/servers` and owned by your Linux user (`PUID`/`PGID`), not `root`.
- **Built-in Plugin & Mod Store**: Search and 1-click install plugins directly from **Modrinth** and **Hangar (PaperMC)** (or Fabric mods), plus toggle enable/disable and delete installed JARs.
- **Easy Backups with Choosable Folder**: Visually browse your home folder (and create new folders) right from the UI to choose where backups are saved — globally or per server. Supports 1-click live backups, cron schedules, retention limits, download, and restore.
- **Clean, Fast Navigation**: Direct sidebar server switcher, live WebSocket console, visual `server.properties` editor, file manager with inline editor, and player controls.
- **Reachable on Port 4040**: Default panel port is `4040` (configurable via `PANEL_PORT`).

## Quick Deploy via SSH (One Command)

From your local computer, run:

```bash
chmod +x deploy.sh
./deploy.sh user@your-server-ip
```

This automatically:
1. Copies CraftDeck to `~/craftdeck` on your remote server.
2. Creates `~/minecraft/servers`, `~/minecraft/backups`, and `~/minecraft/data` owned by your user.
3. Generates `.env` with your remote `UID`, `GID`, and `$HOME`.
4. Builds and starts the Docker container on **port 4040**.

Then open `http://<your-server-ip>:4040` in your browser and create your admin account!

## Manual Deployment on the Server

If you are already SSH'd into your server:

```bash
git clone <your-repo> ~/craftdeck   # or copy the craftdeck folder
cd ~/craftdeck
chmod +x deploy.sh
./deploy.sh
```

Or manually with Docker Compose:

```bash
cp .env.example .env
# Edit .env with your HOST_HOME, PUID (`id -u`), PGID (`id -g`), and PANEL_PORT=4040
mkdir -p ~/minecraft/servers ~/minecraft/backups ~/minecraft/data
docker compose up -d --build
```

## Firewall Note

Make sure port `4040` (web panel) and `25565` (Minecraft) are open if you use `ufw`:

```bash
sudo ufw allow 4040/tcp
sudo ufw allow 25565/tcp
sudo ufw allow 25565/udp
```
