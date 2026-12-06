import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { SERVERS_DIR } from './config.js';
import { store } from './store.js';
import { downloadServerJar } from './jarDownloader.js';
import { writeServerProperties } from './fileManager.js';
import { getProcessStats } from './sysStats.js';
import { resolveJavaBin } from './javaRuntimes.js';

export const DEFAULT_PORT_MIN = 25565;
export const DEFAULT_PORT_MAX = 25575;

export function validateServerPort(port, excludeServerId = null) {
  const num = Number(port);
  if (!Number.isInteger(num) || num < 1024 || num > 65535) {
    throw new Error('Port must be a number between 1024 and 65535');
  }
  const conflict = store
    .getServers()
    .find((s) => s.id !== excludeServerId && Number(s.port) === num);
  if (conflict) {
    throw new Error(`Port ${num} is already used by "${conflict.name}"`);
  }
  const outsideDefaultRange = num < DEFAULT_PORT_MIN || num > DEFAULT_PORT_MAX;
  return {
    port: num,
    warning: outsideDefaultRange
      ? `Port ${num} is outside the default Docker range (${DEFAULT_PORT_MIN}-${DEFAULT_PORT_MAX}). Make sure it is mapped in docker-compose.yml.`
      : null,
  };
}

export function getPortSummary() {
  const used = store.getServers().map((s) => ({
    port: Number(s.port),
    serverId: s.id,
    serverName: s.name,
  }));
  const usedSet = new Set(used.map((u) => u.port));
  let nextAvailable = DEFAULT_PORT_MIN;
  while (usedSet.has(nextAvailable) && nextAvailable < 65535) {
    nextAvailable += 1;
  }
  return {
    used,
    nextAvailable,
    defaultRange: { min: DEFAULT_PORT_MIN, max: DEFAULT_PORT_MAX },
  };
}

export function listCrashReports(serverDir) {
  const crashDir = path.join(serverDir, 'crash-reports');
  if (!fs.existsSync(crashDir)) return [];
  return fs
    .readdirSync(crashDir, { withFileTypes: true })
    .filter((e) => e.isFile() && /\.(txt|log)$/i.test(e.name))
    .map((e) => {
      const full = path.join(crashDir, e.name);
      const stat = fs.statSync(full);
      return {
        name: e.name,
        size: stat.size,
        modifiedAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
}

export function readCrashReport(serverDir, filename) {
  const safeName = path.basename(String(filename || ''));
  if (!safeName || safeName !== filename || !/\.(txt|log)$/i.test(safeName)) {
    throw new Error('Invalid crash report filename');
  }
  const crashDir = path.resolve(serverDir, 'crash-reports');
  const target = path.resolve(crashDir, safeName);
  if (!target.startsWith(crashDir + path.sep) || !fs.existsSync(target)) {
    throw new Error('Crash report not found');
  }
  const stat = fs.statSync(target);
  if (stat.size > 2 * 1024 * 1024) {
    throw new Error('Crash report is too large to display (>2 MB)');
  }
  return {
    name: safeName,
    size: stat.size,
    modifiedAt: stat.mtime.toISOString(),
    content: fs.readFileSync(target, 'utf8'),
  };
}

const MAX_LOG_LINES = 500;

const AIKAR_FLAGS = [
  '-XX:+UseG1GC',
  '-XX:+ParallelRefProcEnabled',
  '-XX:MaxGCPauseMillis=200',
  '-XX:+UnlockExperimentalVMOptions',
  '-XX:+DisableExplicitGC',
  '-XX:+AlwaysPreTouch',
  '-XX:G1NewSizePercent=30',
  '-XX:G1MaxNewSizePercent=40',
  '-XX:G1HeapRegionSize=8M',
  '-XX:G1ReservePercent=20',
  '-XX:G1HeapWastePercent=5',
  '-XX:G1MixedGCCountTarget=4',
  '-XX:InitiatingHeapOccupancyPercent=15',
  '-XX:G1MixedGCLiveThresholdPercent=90',
  '-XX:G1RSetUpdatingPauseTimePercent=5',
  '-XX:SurvivorRatio=32',
  '-XX:+PerfDisableSharedMem',
  '-XX:MaxTenuringThreshold=1',
];

function slugify(name) {
  const base = (name || 'server')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return base || 'server';
}

export class ServerManager extends EventEmitter {
  constructor() {
    super();
    this.runtimes = new Map();
    this.statsInterval = setInterval(() => this.pollProcessStats(), 2500);
  }

  getRuntime(serverId) {
    if (!this.runtimes.has(serverId)) {
      this.runtimes.set(serverId, {
        status: 'stopped', // stopped | starting | running | stopping | installing
        process: null,
        pid: null,
        startedAt: null,
        logs: [],
        players: new Set(),
        cpuPercent: 0,
        memoryBytes: 0,
        expectedStop: false,
        crashTimestamps: [],
        lastCrash: null,
        restartTimer: null,
      });
    }
    return this.runtimes.get(serverId);
  }

  getPublicStatus(serverId) {
    const rt = this.getRuntime(serverId);
    return {
      status: rt.status,
      pid: rt.pid,
      startedAt: rt.startedAt,
      players: Array.from(rt.players),
      playerCount: rt.players.size,
      cpuPercent: rt.cpuPercent,
      memoryBytes: rt.memoryBytes,
      lastCrash: rt.lastCrash,
    };
  }

  appendLog(serverId, line) {
    const rt = this.getRuntime(serverId);
    const entry = { ts: Date.now(), line };
    rt.logs.push(entry);
    if (rt.logs.length > MAX_LOG_LINES) {
      rt.logs.splice(0, rt.logs.length - MAX_LOG_LINES);
    }

    // Track server ready state & player join/leave
    if (rt.status === 'starting' && /Done \([\d.]+s\)! For help/.test(line)) {
      rt.status = 'running';
      this.emitStatus(serverId);
    }
    const joinMatch = line.match(/:\s+([A-Za-z0-9_]{3,16}) joined the game/);
    if (joinMatch) {
      rt.players.add(joinMatch[1]);
      this.emitStatus(serverId);
    }
    const leaveMatch = line.match(/:\s+([A-Za-z0-9_]{3,16}) left the game/);
    if (leaveMatch) {
      rt.players.delete(leaveMatch[1]);
      this.emitStatus(serverId);
    }

    this.emit('console', { serverId, entry });
  }

  emitStatus(serverId) {
    this.emit('status', { serverId, runtime: this.getPublicStatus(serverId) });
  }

  async createServer({
    name,
    type = 'paper',
    version = '1.21.4',
    port = 25565,
    minRamMb = 1024,
    maxRamMb = 2048,
    aikarFlags = true,
    acceptEula = true,
    autoStart = false,
    autoRestart = false,
    maxRestartAttempts = 3,
    restartWindowMinutes = 5,
    javaVersion = 'auto',
    backupDir = '',
    motd = 'A CraftDeck Minecraft Server',
  }) {
    validateServerPort(port);

    const id = crypto.randomUUID();
    let slug = slugify(name);
    const existingSlugs = new Set(store.getServers().map((s) => s.slug));
    if (existingSlugs.has(slug)) {
      slug = `${slug}-${id.slice(0, 4)}`;
    }

    const dir = path.join(SERVERS_DIR, slug);
    fs.mkdirSync(dir, { recursive: true });

    const server = store.addServer({
      id,
      slug,
      name: (name || 'Minecraft Server').trim(),
      type,
      version,
      jarFile: 'server.jar',
      dir,
      port: Number(port) || 25565,
      minRamMb: Number(minRamMb) || 1024,
      maxRamMb: Number(maxRamMb) || 2048,
      aikarFlags: Boolean(aikarFlags),
      extraJvmArgs: '',
      javaVersion: javaVersion || 'auto',
      autoStart: Boolean(autoStart),
      autoRestart: Boolean(autoRestart),
      maxRestartAttempts: Math.max(1, Math.min(10, Number(maxRestartAttempts) || 3)),
      restartWindowMinutes: Math.max(1, Math.min(60, Number(restartWindowMinutes) || 5)),
      backupDir: backupDir || '',
      backupScheduleEnabled: false,
      backupCron: '0 4 * * *',
      backupRetention: 5,
      createdAt: new Date().toISOString(),
    });

    if (acceptEula) {
      fs.writeFileSync(path.join(dir, 'eula.txt'), 'eula=true\n', 'utf8');
    }

    writeServerProperties(dir, {
      'server-port': String(server.port),
      motd,
      'enable-command-block': 'false',
      'max-players': '20',
      'online-mode': 'true',
      difficulty: 'normal',
      gamemode: 'survival',
    });

    // Download server JAR in background so UI stays responsive and streams progress to console
    if (type !== 'custom') {
      const rt = this.getRuntime(id);
      rt.status = 'installing';
      this.emitStatus(id);
      this.appendLog(id, `[CraftDeck] Downloading ${type} ${version} server JAR...`);

      downloadServerJar(type, version, dir)
        .then((jarName) => {
          if (jarName) store.updateServer(id, { jarFile: jarName });
          this.appendLog(id, `[CraftDeck] Download complete (${jarName}). Ready to start!`);
          rt.status = 'stopped';
          this.emitStatus(id);
        })
        .catch((err) => {
          this.appendLog(id, `[CraftDeck] ERROR downloading JAR: ${err.message}`);
          rt.status = 'stopped';
          this.emitStatus(id);
        });
    }

    return server;
  }

  startServer(serverId) {
    const server = store.getServer(serverId);
    if (!server) throw new Error('Server not found');

    const rt = this.getRuntime(serverId);
    if (rt.process || rt.status === 'running' || rt.status === 'starting') {
      throw new Error('Server is already running');
    }
    if (rt.status === 'installing') {
      throw new Error('Server JAR is still downloading');
    }

    const jarPath = path.join(server.dir, server.jarFile || 'server.jar');
    if (!fs.existsSync(jarPath)) {
      throw new Error(
        `Server JAR "${server.jarFile || 'server.jar'}" not found in ${server.dir}. Upload one or re-download in Settings.`
      );
    }

    // Ensure eula.txt is accepted
    const eulaPath = path.join(server.dir, 'eula.txt');
    if (!fs.existsSync(eulaPath)) {
      fs.writeFileSync(eulaPath, 'eula=true\n', 'utf8');
    }

    const jvmArgs = [
      `-Xms${server.minRamMb || 1024}M`,
      `-Xmx${server.maxRamMb || 2048}M`,
    ];
    if (server.aikarFlags) {
      jvmArgs.push(...AIKAR_FLAGS);
    }
    if (server.extraJvmArgs) {
      jvmArgs.push(...server.extraJvmArgs.trim().split(/\s+/).filter(Boolean));
    }
    jvmArgs.push('-jar', server.jarFile || 'server.jar', 'nogui');

    if (rt.restartTimer) {
      clearTimeout(rt.restartTimer);
      rt.restartTimer = null;
    }

    const { bin: javaBin, label: javaLabel } = resolveJavaBin(
      server.javaVersion || 'auto',
      server.version,
      server.type
    );

    rt.status = 'starting';
    rt.expectedStop = false;
    rt.lastCrash = null;
    rt.players.clear();
    rt.startedAt = new Date().toISOString();
    this.appendLog(
      serverId,
      `[CraftDeck] Starting ${server.name} (${server.type} ${server.version}) on port ${server.port} using ${javaLabel}...`
    );
    this.emitStatus(serverId);

    const child = spawn(javaBin, jvmArgs, {
      cwd: server.dir,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    rt.process = child;
    rt.pid = child.pid;
    this.emitStatus(serverId);

    let stdoutBuf = '';
    child.stdout.on('data', (chunk) => {
      stdoutBuf += chunk.toString('utf8');
      const lines = stdoutBuf.split(/\r?\n/);
      stdoutBuf = lines.pop() ?? '';
      for (const line of lines) {
        if (line.length) this.appendLog(serverId, line);
      }
    });

    let stderrBuf = '';
    child.stderr.on('data', (chunk) => {
      stderrBuf += chunk.toString('utf8');
      const lines = stderrBuf.split(/\r?\n/);
      stderrBuf = lines.pop() ?? '';
      for (const line of lines) {
        if (line.length) this.appendLog(serverId, `[STDERR] ${line}`);
      }
    });

    child.on('error', (err) => {
      this.appendLog(serverId, `[CraftDeck] Failed to launch Java: ${err.message}`);
      rt.process = null;
      rt.pid = null;
      rt.status = 'stopped';
      rt.startedAt = null;
      rt.players.clear();
      rt.cpuPercent = 0;
      rt.memoryBytes = 0;
      this.emitStatus(serverId);
    });

    child.on('exit', (code, signal) => {
      const wasExpected = rt.expectedStop;
      this.appendLog(
        serverId,
        `[CraftDeck] Server process exited (code=${code ?? 'null'}, signal=${signal ?? 'none'}).`
      );
      rt.process = null;
      rt.pid = null;
      rt.status = 'stopped';
      rt.startedAt = null;
      rt.players.clear();
      rt.cpuPercent = 0;
      rt.memoryBytes = 0;

      const isCrash = !wasExpected && (code !== 0 || signal !== null);
      if (isCrash) {
        const latestServer = store.getServer(serverId);
        const windowMs = (latestServer?.restartWindowMinutes || 5) * 60 * 1000;
        const maxAttempts = latestServer?.maxRestartAttempts || 3;
        const now = Date.now();
        rt.crashTimestamps = rt.crashTimestamps.filter((ts) => now - ts <= windowMs);
        rt.crashTimestamps.push(now);
        const attempt = rt.crashTimestamps.length;

        if (latestServer?.autoRestart && attempt <= maxAttempts) {
          const delaySec = Math.min(120, 5 * Math.pow(3, attempt - 1));
          rt.lastCrash = {
            at: new Date().toISOString(),
            code,
            signal,
            attempt,
            maxAttempts,
            restartScheduled: true,
            nextRetryInSec: delaySec,
          };
          this.appendLog(
            serverId,
            `[CraftDeck] Unexpected exit detected. Auto-restarting in ${delaySec}s (attempt ${attempt}/${maxAttempts})...`
          );
          rt.restartTimer = setTimeout(() => {
            rt.restartTimer = null;
            try {
              const current = store.getServer(serverId);
              if (current && !rt.process && !rt.expectedStop) {
                this.startServer(serverId);
              }
            } catch (err) {
              this.appendLog(serverId, `[CraftDeck] Auto-restart failed: ${err.message}`);
            }
          }, delaySec * 1000);
        } else {
          rt.lastCrash = {
            at: new Date().toISOString(),
            code,
            signal,
            attempt,
            maxAttempts,
            restartScheduled: false,
            nextRetryInSec: null,
          };
          if (latestServer?.autoRestart) {
            this.appendLog(
              serverId,
              `[CraftDeck] Crash loop detected (${attempt} crashes in ${latestServer.restartWindowMinutes || 5}m). Auto-restart paused.`
            );
          }
        }
        this.emit('crash', { serverId, crash: rt.lastCrash });
      } else {
        rt.lastCrash = null;
      }

      this.emitStatus(serverId);
    });
  }

  sendCommand(serverId, command) {
    const rt = this.getRuntime(serverId);
    if (!rt.process || !rt.process.stdin.writable) {
      throw new Error('Server is not running');
    }
    const clean = String(command || '').replace(/[\r\n]+/g, ' ').trim();
    if (!clean) return;
    this.appendLog(serverId, `> ${clean}`);
    rt.process.stdin.write(`${clean}\n`);
  }

  stopServer(serverId) {
    const rt = this.getRuntime(serverId);
    if (rt.restartTimer) {
      clearTimeout(rt.restartTimer);
      rt.restartTimer = null;
    }
    rt.expectedStop = true;
    rt.lastCrash = null;
    if (!rt.process) {
      this.emitStatus(serverId);
      return;
    }
    rt.status = 'stopping';
    this.emitStatus(serverId);
    this.appendLog(serverId, '[CraftDeck] Sending graceful stop command...');
    try {
      rt.process.stdin.write('stop\n');
    } catch {
      rt.process.kill('SIGTERM');
    }
  }

  killServer(serverId) {
    const rt = this.getRuntime(serverId);
    if (rt.restartTimer) {
      clearTimeout(rt.restartTimer);
      rt.restartTimer = null;
    }
    rt.expectedStop = true;
    rt.lastCrash = null;
    if (!rt.process) {
      this.emitStatus(serverId);
      return;
    }
    this.appendLog(serverId, '[CraftDeck] Force killing server process (SIGKILL)...');
    rt.process.kill('SIGKILL');
  }

  async restartServer(serverId) {
    const rt = this.getRuntime(serverId);
    if (rt.process) {
      await new Promise((resolve) => {
        const onExit = () => resolve();
        rt.process.once('exit', onExit);
        this.stopServer(serverId);
        setTimeout(() => {
          if (rt.process) this.killServer(serverId);
          resolve();
        }, 20000);
      });
    }
    this.startServer(serverId);
  }

  async deleteServer(serverId, deleteFiles = false) {
    const server = store.getServer(serverId);
    if (!server) throw new Error('Server not found');
    const rt = this.getRuntime(serverId);
    if (rt.process) {
      this.killServer(serverId);
      await new Promise((r) => setTimeout(r, 800));
    }
    if (deleteFiles && fs.existsSync(server.dir)) {
      fs.rmSync(server.dir, { recursive: true, force: true });
    }
    this.runtimes.delete(serverId);
    store.deleteServer(serverId);
  }

  async pollProcessStats() {
    for (const [serverId, rt] of this.runtimes.entries()) {
      if (rt.pid && (rt.status === 'running' || rt.status === 'starting')) {
        const stats = await getProcessStats(rt.pid);
        rt.cpuPercent = stats.cpuPercent;
        rt.memoryBytes = stats.memoryBytes;
        this.emit('stats', {
          serverId,
          cpuPercent: stats.cpuPercent,
          memoryBytes: stats.memoryBytes,
        });
      }
    }
  }

  autoStartServers() {
    for (const server of store.getServers()) {
      if (server.autoStart) {
        try {
          this.startServer(server.id);
        } catch (err) {
          console.error(`[serverManager] Auto-start failed for ${server.name}:`, err.message);
        }
      }
    }
  }

  async shutdownAll() {
    clearInterval(this.statsInterval);
    const promises = [];
    for (const [serverId, rt] of this.runtimes.entries()) {
      if (rt.restartTimer) {
        clearTimeout(rt.restartTimer);
        rt.restartTimer = null;
      }
      rt.expectedStop = true;
      if (rt.process) {
        promises.push(
          new Promise((resolve) => {
            rt.process.once('exit', resolve);
            this.stopServer(serverId);
            setTimeout(() => {
              if (rt.process) this.killServer(serverId);
              resolve();
            }, 15000);
          })
        );
      }
    }
    await Promise.all(promises);
  }
}
