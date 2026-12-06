# CraftDeck — Modern Docker Minecraft Server Panel

A calm, fast, Claude-inspired Minecraft server controller built in Docker as a better alternative to Crafty Controller.

## Highlights

- **Claude-Inspired Design**: Warm parchment light mode & warm charcoal dark mode (toggle in sidebar), editorial serif headings, terracotta accents, and clean uncluttered navigation.
- **10 Server Platforms & Full Version Lists**: Auto-download **Paper**, **Purpur**, **Folia**, **Velocity**, **Vanilla** (with optional snapshots), **Fabric**, **NeoForge**, **Forge**, **Quilt**, or bring a **Custom JAR**, with a searchable version picker.
- **Dedicated Plugin Store & Mod Store**:
  - **Plugin Store**: Search & 1-click install from **Modrinth** and **Hangar (PaperMC)** into `/plugins`.
  - **Mod Store**: Search & 1-click install **Fabric, NeoForge, Forge, and Quilt** mods from **Modrinth** into `/mods`, with loader & category filters.
- **Home-Folder Storage (never `/root` or `/var`)**: Servers live in `~/minecraft/servers` owned by your host user (`PUID`/`PGID`).
- **Easy Backups with Choosable Folder**: Visually browse your home folder (and create new folders) right from the UI to pick where backups are saved — globally or per server.
- **Automatic GitHub Auto-Updater**: Once deployed, `deploy.sh` installs a lightweight cron job (`update.sh`) that checks GitHub every 5 minutes (and also supports 1-click **"Update Now"** from **Settings & Updates** in the UI). Just `git push` and your server updates itself!

## First-Time Setup on Your Server

SSH into your server, clone your repo, and run `./deploy.sh` **once**:

```bash
git clone git@github.com:loyaleurofighter/craftdeck.git ~/craftdeck
cd ~/craftdeck
./deploy.sh
```

Then open `http://<your-server-ip>:4040` and create your admin account.

## How Auto-Updates Work

After running `./deploy.sh` once on your server:
- A cron job runs `~/craftdeck/update.sh` every 5 minutes.
- Whenever you push new commits to `main` on GitHub, your server automatically pulls, rebuilds the Docker container, and cleans up old images.
- You can also click **Update Now** in **Settings & Updates** inside the web panel to trigger an immediate pull & rebuild on the next check.

## Firewall Note

```bash
sudo ufw allow 4040/tcp
sudo ufw allow 25565/tcp
sudo ufw allow 25565/udp
```
