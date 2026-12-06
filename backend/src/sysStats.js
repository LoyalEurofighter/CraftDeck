import fs from 'node:fs';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { SERVERS_DIR } from './config.js';

const execFileAsync = promisify(execFile);

let prevCpuTimes = getCpuTotals();

function getCpuTotals() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total +=
      cpu.times.user +
      cpu.times.nice +
      cpu.times.sys +
      cpu.times.idle +
      cpu.times.irq;
  }
  return { idle, total };
}

export function getCpuUsagePercent() {
  const current = getCpuTotals();
  const idleDiff = current.idle - prevCpuTimes.idle;
  const totalDiff = current.total - prevCpuTimes.total;
  prevCpuTimes = current;
  if (totalDiff <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((1 - idleDiff / totalDiff) * 1000) / 10));
}

export async function getDiskStats(targetPath = SERVERS_DIR) {
  try {
    const stat = await fs.promises.statfs(targetPath);
    const total = Number(stat.blocks) * Number(stat.bsize);
    const free = Number(stat.bavail) * Number(stat.bsize);
    const used = Math.max(0, total - free);
    return {
      total,
      used,
      free,
      percent: total > 0 ? Math.round((used / total) * 1000) / 10 : 0,
    };
  } catch {
    return { total: 0, used: 0, free: 0, percent: 0 };
  }
}

export async function getHostStats() {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = Math.max(0, totalMem - freeMem);
  const disk = await getDiskStats(SERVERS_DIR);

  return {
    hostname: os.hostname(),
    platform: `${os.type()} ${os.arch()}`,
    uptime: os.uptime(),
    cpuCores: os.cpus().length,
    cpuPercent: getCpuUsagePercent(),
    memory: {
      total: totalMem,
      used: usedMem,
      free: freeMem,
      percent: totalMem > 0 ? Math.round((usedMem / totalMem) * 1000) / 10 : 0,
    },
    disk,
  };
}

export async function getProcessStats(pid) {
  if (!pid) return { cpuPercent: 0, memoryBytes: 0 };
  try {
    const { stdout } = await execFileAsync('ps', [
      '-p',
      String(pid),
      '-o',
      '%cpu=,rss=',
    ]);
    const parts = stdout.trim().split(/\s+/);
    if (parts.length >= 2) {
      const cpuPercent = parseFloat(parts[0]) || 0;
      const rssKb = parseInt(parts[1], 10) || 0;
      return { cpuPercent, memoryBytes: rssKb * 1024 };
    }
  } catch {
    // Process exited or ps unavailable
  }
  return { cpuPercent: 0, memoryBytes: 0 };
}
