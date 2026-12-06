import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { WebSocketServer } from 'ws';

import {
  PORT,
  SERVERS_DIR,
  DEFAULT_BACKUPS_DIR,
  BACKUP_BROWSE_ROOT,
  HOST_HOME_DISPLAY,
  HOST_SERVERS_DISPLAY,
} from './config.js';
import { store } from './store.js';
import {
  needsSetup,
  createInitialAdmin,
  login,
  changePassword,
  authMiddleware,
  verifyToken,
} from './auth.js';
import { getHostStats } from './sysStats.js';
import {
  ServerManager,
  validateServerPort,
  getPortSummary,
  listCrashReports,
  readCrashReport,
} from './serverManager.js';
import { listJavaRuntimes } from './javaRuntimes.js';
import {
  createSchedule,
  validateScheduleInput,
  executeTask,
  syncTaskSchedules,
} from './taskScheduler.js';
import {
  SERVER_PLATFORMS,
  getAvailableVersions,
  downloadServerJar,
} from './jarDownloader.js';
import {
  searchModrinth,
  searchHangar,
  installFromModrinth,
  installFromHangar,
  listInstalledAddons,
  toggleAddon,
  deleteAddon,
} from './pluginStore.js';
import { checkUpdateStatus, triggerHostUpdate } from './updater.js';
import {
  browseBackupFolders,
  createBackupFolder,
  resolveSafeBackupPath,
  getEffectiveBackupDir,
  createBackup,
  listBackups,
  deleteBackup,
  restoreBackup,
  syncBackupSchedules,
} from './backupManager.js';
import {
  listFiles,
  readTextFile,
  writeTextFile,
  createFolder,
  deleteEntry,
  renameEntry,
  readServerProperties,
  writeServerProperties,
  getUploadTargetPath,
  listPluginConfigs,
} from './fileManager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const serverManager = new ServerManager();

app.use(cors());
app.use(express.json({ limit: '5mb' }));

const upload = multer({
  dest: '/tmp/craftdeck-uploads',
  limits: { fileSize: 512 * 1024 * 1024 }, // 512 MB
});

// Helper for async route errors
const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch((err) => {
    console.error('[API Error]', err.message);
    res.status(400).json({ error: err.message || 'Request failed' });
  });

// --- Auth & Setup ---
app.get('/api/auth/status', (req, res) => {
  res.json({
    needsSetup: needsSetup(),
    panelName: store.getSettings().panelName || 'CraftDeck',
  });
});

app.post(
  '/api/auth/setup',
  wrap(async (req, res) => {
    const { username, password } = req.body;
    const result = await createInitialAdmin(username, password);
    res.json(result);
  })
);

app.post(
  '/api/auth/login',
  wrap(async (req, res) => {
    const { username, password } = req.body;
    const result = await login(username, password);
    res.json(result);
  })
);

app.get('/api/auth/me', authMiddleware, (req, res) => {
  res.json({ user: req.user });
});

app.post(
  '/api/auth/change-password',
  authMiddleware,
  wrap(async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    await changePassword(req.user.sub, currentPassword, newPassword);
    res.json({ ok: true });
  })
);

// --- System & Global Settings ---
app.get(
  '/api/system/stats',
  authMiddleware,
  wrap(async (req, res) => {
    const stats = await getHostStats();
    res.json({
      ...stats,
      paths: {
        serversDir: SERVERS_DIR,
        defaultBackupsDir: DEFAULT_BACKUPS_DIR,
        backupBrowseRoot: BACKUP_BROWSE_ROOT,
        hostHomeDisplay: HOST_HOME_DISPLAY,
        hostServersDisplay: HOST_SERVERS_DISPLAY,
      },
    });
  })
);

app.get('/api/settings', authMiddleware, (req, res) => {
  res.json(store.getSettings());
});

app.put(
  '/api/settings',
  authMiddleware,
  wrap(async (req, res) => {
    const patch = {};
    if (typeof req.body.panelName === 'string' && req.body.panelName.trim()) {
      patch.panelName = req.body.panelName.trim();
    }
    if (typeof req.body.defaultBackupDir === 'string' && req.body.defaultBackupDir.trim()) {
      const safeDir = resolveSafeBackupPath(req.body.defaultBackupDir.trim());
      fs.mkdirSync(safeDir, { recursive: true });
      patch.defaultBackupDir = safeDir;
    }
    if (req.body.defaultBackupRetention !== undefined) {
      patch.defaultBackupRetention = Math.max(
        1,
        Math.min(100, Number(req.body.defaultBackupRetention) || 5)
      );
    }
    const updated = store.updateSettings(patch);
    res.json(updated);
  })
);

// --- Backup Folder Browser (Choosable Folder!) ---
app.get(
  '/api/backups/folders',
  authMiddleware,
  wrap(async (req, res) => {
    const requestedPath = typeof req.query.path === 'string' ? req.query.path : '';
    res.json(browseBackupFolders(requestedPath));
  })
);

app.post(
  '/api/backups/folders',
  authMiddleware,
  wrap(async (req, res) => {
    const { parentPath, name } = req.body;
    res.json(createBackupFolder(parentPath, name));
  })
);

// --- Auto-Updater ---
app.get(
  '/api/system/update-status',
  authMiddleware,
  wrap(async (req, res) => {
    res.json(await checkUpdateStatus());
  })
);

app.post(
  '/api/system/update-trigger',
  authMiddleware,
  wrap(async (req, res) => {
    res.json(triggerHostUpdate());
  })
);

// --- Minecraft Platforms & Versions ---
app.get('/api/system/java-runtimes', authMiddleware, (req, res) => {
  res.json({ runtimes: listJavaRuntimes() });
});

app.get('/api/servers/ports', authMiddleware, (req, res) => {
  res.json(getPortSummary());
});

app.get('/api/platforms', authMiddleware, (req, res) => {
  res.json({ platforms: SERVER_PLATFORMS });
});

app.get(
  '/api/versions/:type',
  authMiddleware,
  wrap(async (req, res) => {
    const includeSnapshots = req.query.snapshots === 'true';
    const versions = await getAvailableVersions(req.params.type, includeSnapshots);
    res.json({ versions });
  })
);

// --- Servers CRUD & Power Controls ---
app.get('/api/servers', authMiddleware, (req, res) => {
  const servers = store.getServers().map((s) => ({
    ...s,
    effectiveBackupDir: getEffectiveBackupDir(s),
    runtime: serverManager.getPublicStatus(s.id),
  }));
  res.json({ servers });
});

app.post(
  '/api/servers',
  authMiddleware,
  wrap(async (req, res) => {
    const portCheck = validateServerPort(req.body.port ?? 25565);
    const server = await serverManager.createServer({
      ...req.body,
      port: portCheck.port,
    });
    syncBackupSchedules(() => serverManager);
    syncTaskSchedules(() => serverManager);
    res.status(201).json({
      server: {
        ...server,
        effectiveBackupDir: getEffectiveBackupDir(server),
        runtime: serverManager.getPublicStatus(server.id),
      },
      portWarning: portCheck.warning,
    });
  })
);

app.get('/api/servers/:id', authMiddleware, (req, res) => {
  const server = store.getServer(req.params.id);
  if (!server) return res.status(404).json({ error: 'Server not found' });
  const rt = serverManager.getRuntime(server.id);
  res.json({
    server: {
      ...server,
      effectiveBackupDir: getEffectiveBackupDir(server),
      runtime: serverManager.getPublicStatus(server.id),
      logs: rt.logs,
    },
  });
});

app.put(
  '/api/servers/:id',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });

    const patch = {};
    const fields = [
      'name',
      'jarFile',
      'extraJvmArgs',
      'backupCron',
      'javaVersion',
    ];
    for (const f of fields) {
      if (typeof req.body[f] === 'string') patch[f] = req.body[f];
    }
    let portWarning = null;
    if (req.body.port !== undefined) {
      const portCheck = validateServerPort(req.body.port, server.id);
      patch.port = portCheck.port;
      portWarning = portCheck.warning;
    }
    if (req.body.minRamMb !== undefined) patch.minRamMb = Math.max(256, Number(req.body.minRamMb) || 1024);
    if (req.body.maxRamMb !== undefined) patch.maxRamMb = Math.max(512, Number(req.body.maxRamMb) || 2048);
    if (req.body.aikarFlags !== undefined) patch.aikarFlags = Boolean(req.body.aikarFlags);
    if (req.body.autoStart !== undefined) patch.autoStart = Boolean(req.body.autoStart);
    if (req.body.autoRestart !== undefined) patch.autoRestart = Boolean(req.body.autoRestart);
    if (req.body.maxRestartAttempts !== undefined) {
      patch.maxRestartAttempts = Math.max(1, Math.min(10, Number(req.body.maxRestartAttempts) || 3));
    }
    if (req.body.restartWindowMinutes !== undefined) {
      patch.restartWindowMinutes = Math.max(1, Math.min(60, Number(req.body.restartWindowMinutes) || 5));
    }
    if (req.body.backupScheduleEnabled !== undefined) {
      patch.backupScheduleEnabled = Boolean(req.body.backupScheduleEnabled);
    }
    if (req.body.backupRetention !== undefined) {
      patch.backupRetention = Math.max(1, Math.min(100, Number(req.body.backupRetention) || 5));
    }
    if (req.body.backupDir !== undefined) {
      if (req.body.backupDir === '') {
        patch.backupDir = '';
      } else {
        const safe = resolveSafeBackupPath(req.body.backupDir);
        fs.mkdirSync(safe, { recursive: true });
        patch.backupDir = safe;
      }
    }

    const updated = store.updateServer(server.id, patch);
    if (patch.port) {
      writeServerProperties(updated.dir, { 'server-port': String(updated.port) });
    }
    syncBackupSchedules(() => serverManager);
    res.json({
      server: {
        ...updated,
        effectiveBackupDir: getEffectiveBackupDir(updated),
        runtime: serverManager.getPublicStatus(updated.id),
      },
      portWarning,
    });
  })
);

app.delete(
  '/api/servers/:id',
  authMiddleware,
  wrap(async (req, res) => {
    const deleteFiles = req.query.deleteFiles === 'true';
    await serverManager.deleteServer(req.params.id, deleteFiles);
    syncBackupSchedules(() => serverManager);
    syncTaskSchedules(() => serverManager);
    res.json({ ok: true });
  })
);

// --- Crash Reports ---
app.get(
  '/api/servers/:id/crash-reports',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    res.json({ reports: listCrashReports(server.dir) });
  })
);

app.get(
  '/api/servers/:id/crash-reports/:filename',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    res.json(readCrashReport(server.dir, req.params.filename));
  })
);

// --- Scheduled Tasks ---
app.get(
  '/api/servers/:id/schedules',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    res.json({ schedules: store.getSchedules(server.id) });
  })
);

app.post(
  '/api/servers/:id/schedules',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    const task = createSchedule(server.id, req.body);
    syncTaskSchedules(() => serverManager);
    res.status(201).json({ schedule: task });
  })
);

app.put(
  '/api/servers/:id/schedules/:taskId',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    const existing = store.getSchedule(req.params.taskId);
    if (!existing || existing.serverId !== server.id) {
      return res.status(404).json({ error: 'Scheduled task not found' });
    }
    const validated = validateScheduleInput({ ...existing, ...req.body });
    const updated = store.updateSchedule(existing.id, validated);
    syncTaskSchedules(() => serverManager);
    res.json({ schedule: updated });
  })
);

app.delete(
  '/api/servers/:id/schedules/:taskId',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    const existing = store.getSchedule(req.params.taskId);
    if (!existing || existing.serverId !== server.id) {
      return res.status(404).json({ error: 'Scheduled task not found' });
    }
    store.deleteSchedule(existing.id);
    syncTaskSchedules(() => serverManager);
    res.json({ ok: true });
  })
);

app.post(
  '/api/servers/:id/schedules/:taskId/run',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    const existing = store.getSchedule(req.params.taskId);
    if (!existing || existing.serverId !== server.id) {
      return res.status(404).json({ error: 'Scheduled task not found' });
    }
    const result = await executeTask(existing, serverManager);
    res.json({ result, schedule: store.getSchedule(existing.id) });
  })
);

app.post(
  '/api/servers/:id/power',
  authMiddleware,
  wrap(async (req, res) => {
    const { action } = req.body;
    const id = req.params.id;
    if (action === 'start') serverManager.startServer(id);
    else if (action === 'stop') serverManager.stopServer(id);
    else if (action === 'restart') await serverManager.restartServer(id);
    else if (action === 'kill') serverManager.killServer(id);
    else throw new Error('Invalid power action');
    res.json({ runtime: serverManager.getPublicStatus(id) });
  })
);

app.post(
  '/api/servers/:id/command',
  authMiddleware,
  wrap(async (req, res) => {
    serverManager.sendCommand(req.params.id, req.body.command);
    res.json({ ok: true });
  })
);

app.post(
  '/api/servers/:id/reinstall-jar',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    const type = req.body.type || server.type;
    const version = req.body.version || server.version;
    const jarName = await downloadServerJar(type, version, server.dir);
    const updated = store.updateServer(server.id, {
      type,
      version,
      jarFile: jarName || server.jarFile,
    });
    res.json({ server: updated });
  })
);

// --- Plugin & Mod Store ---
app.get(
  '/api/servers/:id/plugins/search',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    const mode = req.query.mode === 'mod' ? 'mod' : 'plugin';
    const source = mode === 'plugin' && req.query.source === 'hangar' ? 'hangar' : 'modrinth';
    const query = String(req.query.q || '');
    const version = String(req.query.version || '');
    const category = String(req.query.category || '');
    const loader = String(req.query.loader || '');
    const offset = Number(req.query.offset || 0);
    const limit = Number(req.query.limit || 24);

    const results =
      source === 'hangar'
        ? await searchHangar({ query, version, offset, limit })
        : await searchModrinth({
            query,
            version,
            mode,
            loader,
            category,
            offset,
            limit,
          });
    res.json(results);
  })
);

app.get(
  '/api/servers/:id/plugins/installed',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    const mode = req.query.mode === 'mod' ? 'mod' : 'plugin';
    res.json(listInstalledAddons(server, mode));
  })
);

app.post(
  '/api/servers/:id/plugins/install',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    const { source = 'modrinth', projectId, mcVersion, mode = 'plugin', loader = '' } = req.body;
    const installed =
      source === 'hangar'
        ? await installFromHangar(server, projectId)
        : await installFromModrinth(server, projectId, { mcVersion, mode, loader });
    res.json({ installed });
  })
);

app.post(
  '/api/servers/:id/plugins/toggle',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    const mode = req.body.mode === 'mod' ? 'mod' : 'plugin';
    const result = toggleAddon(server, req.body.filename, mode);
    res.json(result);
  })
);

app.delete(
  '/api/servers/:id/plugins/:filename',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    const mode = req.query.mode === 'mod' ? 'mod' : 'plugin';
    deleteAddon(server, req.params.filename, mode);
    res.json({ ok: true });
  })
);

// --- Backups ---
app.get('/api/servers/:id/backups', authMiddleware, (req, res) => {
  const server = store.getServer(req.params.id);
  if (!server) return res.status(404).json({ error: 'Server not found' });
  res.json({
    backupDir: getEffectiveBackupDir(server),
    customBackupDir: server.backupDir || '',
    backups: listBackups(server.id),
  });
});

app.post(
  '/api/servers/:id/backups',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    const isOnline = serverManager.getRuntime(server.id).status === 'running';
    const record = await createBackup(server, {
      label: req.body.label || 'Manual Backup',
      sendCommand: isOnline
        ? (cmd) => serverManager.sendCommand(server.id, cmd)
        : undefined,
    });
    res.status(201).json({ backup: record });
  })
);

app.post(
  '/api/servers/:id/backups/:backupId/restore',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    if (serverManager.getRuntime(server.id).process) {
      throw new Error('Please stop the server before restoring a backup');
    }
    const backup = await restoreBackup(server, req.params.backupId);
    res.json({ restored: backup });
  })
);

app.get('/api/backups/:backupId/download', authMiddleware, (req, res) => {
  const backup = store.getBackups().find((b) => b.id === req.params.backupId);
  if (!backup || !fs.existsSync(backup.path)) {
    return res.status(404).json({ error: 'Backup file not found' });
  }
  res.download(backup.path, backup.filename);
});

app.delete(
  '/api/backups/:backupId',
  authMiddleware,
  wrap(async (req, res) => {
    deleteBackup(req.params.backupId);
    res.json({ ok: true });
  })
);

// --- Files, Plugin Configs & server.properties ---
app.get(
  '/api/servers/:id/plugin-configs',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    res.json(listPluginConfigs(server.dir));
  })
);

app.get(
  '/api/servers/:id/files',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    res.json(listFiles(server.dir, String(req.query.path || '')));
  })
);

app.get(
  '/api/servers/:id/files/content',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    const content = readTextFile(server.dir, String(req.query.path || ''));
    res.json({ path: req.query.path, content });
  })
);

app.put(
  '/api/servers/:id/files/content',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    writeTextFile(server.dir, req.body.path, req.body.content);
    res.json({ ok: true });
  })
);

app.post(
  '/api/servers/:id/files/mkdir',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    createFolder(server.dir, req.body.path);
    res.json({ ok: true });
  })
);

app.post(
  '/api/servers/:id/files/rename',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    renameEntry(server.dir, req.body.oldPath, req.body.newPath);
    res.json({ ok: true });
  })
);

app.delete(
  '/api/servers/:id/files',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    deleteEntry(server.dir, String(req.query.path || ''));
    res.json({ ok: true });
  })
);

app.post(
  '/api/servers/:id/files/upload',
  authMiddleware,
  upload.single('file'),
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    if (!req.file) throw new Error('No file uploaded');
    const relDir = String(req.body.dir || '');
    const target = getUploadTargetPath(server.dir, relDir, req.file.originalname);
    fs.copyFileSync(req.file.path, target);
    fs.unlinkSync(req.file.path);
    res.json({ ok: true, filename: path.basename(target) });
  })
);

app.get(
  '/api/servers/:id/properties',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    res.json({ properties: readServerProperties(server.dir) });
  })
);

app.put(
  '/api/servers/:id/properties',
  authMiddleware,
  wrap(async (req, res) => {
    const server = store.getServer(req.params.id);
    if (!server) return res.status(404).json({ error: 'Server not found' });
    const merged = writeServerProperties(server.dir, req.body.properties || {});
    if (merged['server-port']) {
      store.updateServer(server.id, { port: Number(merged['server-port']) || server.port });
    }
    res.json({ properties: merged });
  })
);

// --- Serve built Frontend in production ---
const publicDir = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(publicDir, 'index.html'));
  });
}

// --- HTTP + WebSocket Server ---
const httpServer = http.createServer(app);
const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

wss.on('connection', (ws, req) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const token = url.searchParams.get('token');
  if (!token || !verifyToken(token)) {
    ws.close(4001, 'Unauthorized');
    return;
  }

  ws.subscribedServerId = url.searchParams.get('serverId') || null;

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString('utf8'));
      if (msg.type === 'subscribe') {
        ws.subscribedServerId = msg.serverId || null;
      } else if (msg.type === 'command' && msg.serverId && msg.command) {
        serverManager.sendCommand(msg.serverId, msg.command);
      }
    } catch {
      // ignore malformed messages
    }
  });
});

function broadcast(payload, filterServerId = null) {
  const serialized = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState !== 1) continue;
    if (filterServerId && client.subscribedServerId && client.subscribedServerId !== filterServerId) {
      continue;
    }
    client.send(serialized);
  }
}

serverManager.on('console', ({ serverId, entry }) => {
  broadcast({ type: 'console', serverId, entry }, serverId);
});

serverManager.on('status', ({ serverId, runtime }) => {
  broadcast({ type: 'status', serverId, runtime });
});

serverManager.on('stats', ({ serverId, cpuPercent, memoryBytes }) => {
  broadcast({ type: 'stats', serverId, cpuPercent, memoryBytes });
});

serverManager.on('crash', ({ serverId, crash }) => {
  broadcast({ type: 'crash', serverId, crash });
});

// Initialize schedules and auto-start servers
syncBackupSchedules(() => serverManager);
syncTaskSchedules(() => serverManager);
serverManager.autoStartServers();

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`CraftDeck panel running on http://0.0.0.0:${PORT}`);
  console.log(`Servers folder: ${SERVERS_DIR}`);
  console.log(`Default backups folder: ${DEFAULT_BACKUPS_DIR}`);
});

async function handleShutdown() {
  console.log('\n[CraftDeck] Shutting down gracefully...');
  await serverManager.shutdownAll();
  httpServer.close(() => process.exit(0));
}

process.on('SIGINT', handleShutdown);
process.on('SIGTERM', handleShutdown);
