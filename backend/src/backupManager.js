import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import cron from 'node-cron';
import { BACKUP_BROWSE_ROOT, DEFAULT_BACKUPS_DIR } from './config.js';
import { store } from './store.js';

const execFileAsync = promisify(execFile);
const scheduledTasks = new Map();

export function resolveSafeBackupPath(requestedPath) {
  const root = path.resolve(BACKUP_BROWSE_ROOT);
  const target = requestedPath
    ? path.resolve(requestedPath)
    : path.resolve(store.getSettings().defaultBackupDir || DEFAULT_BACKUPS_DIR);

  // Allow paths inside BACKUP_BROWSE_ROOT or DEFAULT_BACKUPS_DIR
  const allowedRoots = [root, path.resolve(DEFAULT_BACKUPS_DIR)];
  const isAllowed = allowedRoots.some(
    (r) => target === r || target.startsWith(r + path.sep)
  );
  if (!isAllowed) {
    throw new Error(`Backup folder must be inside ${root}`);
  }
  return target;
}

export function browseBackupFolders(requestedPath) {
  const root = path.resolve(BACKUP_BROWSE_ROOT);
  const current = requestedPath ? resolveSafeBackupPath(requestedPath) : root;

  if (!fs.existsSync(current)) {
    fs.mkdirSync(current, { recursive: true });
  }

  const entries = fs.readdirSync(current, { withFileTypes: true });
  const folders = entries
    .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
    .map((e) => ({
      name: e.name,
      path: path.join(current, e.name),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const parent =
    current === root ? null : path.dirname(current);

  return {
    root,
    current,
    parent,
    folders,
  };
}

export function createBackupFolder(parentPath, folderName) {
  const safeName = (folderName || '').trim().replace(/[^a-zA-Z0-9._ -]/g, '');
  if (!safeName || safeName === '.' || safeName === '..') {
    throw new Error('Invalid folder name');
  }
  const safeParent = resolveSafeBackupPath(parentPath);
  const target = resolveSafeBackupPath(path.join(safeParent, safeName));
  fs.mkdirSync(target, { recursive: true });
  return { path: target, name: safeName };
}

export function getEffectiveBackupDir(server) {
  const dir =
    server.backupDir ||
    store.getSettings().defaultBackupDir ||
    DEFAULT_BACKUPS_DIR;
  return resolveSafeBackupPath(dir);
}

export async function createBackup(server, { label = '', sendCommand } = {}) {
  if (!fs.existsSync(server.dir)) {
    throw new Error('Server directory does not exist');
  }

  const baseBackupDir = getEffectiveBackupDir(server);
  const serverBackupDir = path.join(baseBackupDir, server.slug);
  fs.mkdirSync(serverBackupDir, { recursive: true });

  const stamp = new Date()
    .toISOString()
    .replace(/[:.]/g, '-')
    .replace('T', '_')
    .slice(0, 19);
  const safeLabel = label
    ? `_${label.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}`
    : '';
  const filename = `${server.slug}_${stamp}${safeLabel}.tar.gz`;
  const archivePath = path.join(serverBackupDir, filename);

  // Pause world auto-saving briefly if server is online
  if (typeof sendCommand === 'function') {
    try {
      sendCommand('save-off');
      sendCommand('save-all flush');
      await new Promise((r) => setTimeout(r, 1500));
    } catch {
      // ignore if offline
    }
  }

  try {
    await execFileAsync('tar', [
      '-czf',
      archivePath,
      '--exclude=*.downloading',
      '-C',
      server.dir,
      '.',
    ]);
  } finally {
    if (typeof sendCommand === 'function') {
      try {
        sendCommand('save-on');
      } catch {
        // ignore
      }
    }
  }

  const stat = fs.statSync(archivePath);
  const record = store.addBackup({
    id: crypto.randomUUID(),
    serverId: server.id,
    serverName: server.name,
    filename,
    path: archivePath,
    folder: serverBackupDir,
    size: stat.size,
    label: label || 'Manual Backup',
    createdAt: new Date().toISOString(),
  });

  // Enforce retention count
  const retention =
    server.backupRetention || store.getSettings().defaultBackupRetention || 5;
  enforceRetention(server.id, retention);

  return record;
}

function enforceRetention(serverId, maxKeep) {
  if (!maxKeep || maxKeep < 1) return;
  const backups = store.getBackups(serverId);
  if (backups.length <= maxKeep) return;
  const toRemove = backups.slice(maxKeep);
  for (const b of toRemove) {
    try {
      if (fs.existsSync(b.path)) fs.unlinkSync(b.path);
    } catch {
      // ignore
    }
    store.deleteBackupRecord(b.id);
  }
}

export function listBackups(serverId) {
  return store.getBackups(serverId).map((b) => ({
    ...b,
    exists: fs.existsSync(b.path),
  }));
}

export function deleteBackup(backupId) {
  const backup = store.getBackups().find((b) => b.id === backupId);
  if (!backup) throw new Error('Backup not found');
  if (fs.existsSync(backup.path)) {
    fs.unlinkSync(backup.path);
  }
  store.deleteBackupRecord(backupId);
}

export async function restoreBackup(server, backupId) {
  const backup = store
    .getBackups(server.id)
    .find((b) => b.id === backupId);
  if (!backup) throw new Error('Backup not found');
  if (!fs.existsSync(backup.path)) {
    throw new Error('Backup archive file no longer exists on disk');
  }

  fs.mkdirSync(server.dir, { recursive: true });
  await execFileAsync('tar', ['-xzf', backup.path, '-C', server.dir]);
  return backup;
}

export function syncBackupSchedules(getServerManager) {
  for (const task of scheduledTasks.values()) {
    task.stop();
  }
  scheduledTasks.clear();

  for (const server of store.getServers()) {
    if (!server.backupScheduleEnabled || !server.backupCron) continue;
    if (!cron.validate(server.backupCron)) continue;

    const task = cron.schedule(server.backupCron, async () => {
      try {
        const fresh = store.getServer(server.id);
        if (!fresh) return;
        const mgr = getServerManager();
        const isOnline = mgr.getRuntime(fresh.id).status === 'running';
        await createBackup(fresh, {
          label: 'Scheduled',
          sendCommand: isOnline
            ? (cmd) => mgr.sendCommand(fresh.id, cmd)
            : undefined,
        });
        console.log(`[backup] Scheduled backup completed for ${fresh.name}`);
      } catch (err) {
        console.error(
          `[backup] Scheduled backup failed for ${server.name}:`,
          err.message
        );
      }
    });
    scheduledTasks.set(server.id, task);
  }
}
