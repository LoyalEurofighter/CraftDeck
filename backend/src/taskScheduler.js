import crypto from 'node:crypto';
import cron from 'node-cron';
import { store } from './store.js';
import { createBackup } from './backupManager.js';

const scheduledJobs = new Map();
const VALID_ACTIONS = new Set(['command', 'restart', 'stop', 'start', 'backup']);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runCountdown(serverManager, serverId, actionLabel, warnSeconds) {
  const total = Math.max(0, Math.min(300, Number(warnSeconds) || 0));
  if (total <= 0) return;

  const rt = serverManager.getRuntime(serverId);
  if (!rt.process || rt.status !== 'running') return;

  const marks = [300, 180, 120, 60, 30, 10, 5].filter((m) => m < total);
  const checkpoints = [total, ...marks, 0];

  for (let i = 0; i < checkpoints.length - 1; i++) {
    const remaining = checkpoints[i];
    const next = checkpoints[i + 1];
    if (!serverManager.getRuntime(serverId).process) return;
    try {
      const unit = remaining >= 60 && remaining % 60 === 0
        ? `${remaining / 60} minute${remaining === 60 ? '' : 's'}`
        : `${remaining} seconds`;
      serverManager.sendCommand(
        serverId,
        `say [CraftDeck] Scheduled ${actionLabel} in ${unit}...`
      );
    } catch {
      return;
    }
    await sleep((remaining - next) * 1000);
  }
}

export function validateScheduleInput(input) {
  const name = String(input.name || '').trim();
  if (!name) throw new Error('Task name is required');

  const cronExpr = String(input.cron || '').trim();
  if (!cron.validate(cronExpr)) {
    throw new Error(`Invalid cron expression: "${cronExpr}"`);
  }

  const action = String(input.action || '').trim();
  if (!VALID_ACTIONS.has(action)) {
    throw new Error(`Invalid task action: "${action}"`);
  }

  const payload = String(input.payload || '').trim();
  if (action === 'command' && !payload) {
    throw new Error('Console command is required for command tasks');
  }

  return {
    name,
    cron: cronExpr,
    action,
    payload,
    onlyWhenEmpty: Boolean(input.onlyWhenEmpty),
    warnSeconds: Math.max(0, Math.min(300, Number(input.warnSeconds) || 0)),
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : true,
  };
}

export function createSchedule(serverId, input) {
  const validated = validateScheduleInput(input);
  const task = {
    id: crypto.randomUUID(),
    serverId,
    ...validated,
    lastRunAt: null,
    lastStatus: null,
    createdAt: new Date().toISOString(),
  };
  return store.addSchedule(task);
}

export async function executeTask(task, serverManager) {
  const server = store.getServer(task.serverId);
  if (!server) throw new Error('Server not found');

  const rt = serverManager.getRuntime(server.id);
  const isRunning = rt.status === 'running' || rt.status === 'starting';

  if (task.onlyWhenEmpty && rt.players.size > 0) {
    serverManager.appendLog(
      server.id,
      `[CraftDeck] Skipped scheduled task "${task.name}" (${rt.players.size} player(s) online).`
    );
    store.updateSchedule(task.id, {
      lastRunAt: new Date().toISOString(),
      lastStatus: 'skipped (players online)',
    });
    return { skipped: true, reason: 'Players online' };
  }

  try {
    if (task.action === 'command') {
      if (!isRunning) {
        store.updateSchedule(task.id, {
          lastRunAt: new Date().toISOString(),
          lastStatus: 'skipped (server offline)',
        });
        return { skipped: true, reason: 'Server offline' };
      }
      serverManager.sendCommand(server.id, task.payload);
    } else if (task.action === 'start') {
      if (!isRunning) {
        serverManager.startServer(server.id);
      }
    } else if (task.action === 'stop') {
      if (isRunning) {
        await runCountdown(serverManager, server.id, 'shutdown', task.warnSeconds);
        serverManager.stopServer(server.id);
      }
    } else if (task.action === 'restart') {
      if (isRunning) {
        await runCountdown(serverManager, server.id, 'restart', task.warnSeconds);
        await serverManager.restartServer(server.id);
      } else {
        serverManager.startServer(server.id);
      }
    } else if (task.action === 'backup') {
      await createBackup(server, {
        label: task.name || 'Scheduled',
        sendCommand:
          rt.status === 'running'
            ? (cmd) => serverManager.sendCommand(server.id, cmd)
            : undefined,
      });
    }

    store.updateSchedule(task.id, {
      lastRunAt: new Date().toISOString(),
      lastStatus: 'ok',
    });
    return { ok: true };
  } catch (err) {
    serverManager.appendLog(
      server.id,
      `[CraftDeck] Scheduled task "${task.name}" failed: ${err.message}`
    );
    store.updateSchedule(task.id, {
      lastRunAt: new Date().toISOString(),
      lastStatus: `error: ${err.message}`,
    });
    throw err;
  }
}

export function syncTaskSchedules(getServerManager) {
  for (const job of scheduledJobs.values()) {
    job.stop();
  }
  scheduledJobs.clear();

  for (const task of store.getSchedules()) {
    if (!task.enabled || !task.cron || !cron.validate(task.cron)) continue;
    const job = cron.schedule(task.cron, () => {
      const currentTask = store.getSchedule(task.id);
      if (!currentTask || !currentTask.enabled) return;
      executeTask(currentTask, getServerManager()).catch((err) => {
        console.error(`[taskScheduler] Task "${currentTask.name}" failed:`, err.message);
      });
    });
    scheduledJobs.set(task.id, job);
  }
}
