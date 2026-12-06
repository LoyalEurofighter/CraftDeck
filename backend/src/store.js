import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, DEFAULT_BACKUPS_DIR } from './config.js';

const DB_FILE = path.join(DATA_DIR, 'db.json');

const DEFAULT_DB = {
  users: [],
  servers: [],
  settings: {
    defaultBackupDir: DEFAULT_BACKUPS_DIR,
    defaultBackupRetention: 5,
    panelName: 'CraftDeck',
  },
  backupHistory: [],
  schedules: [],
};

let state = loadDb();

function loadDb() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      return {
        ...DEFAULT_DB,
        ...parsed,
        settings: { ...DEFAULT_DB.settings, ...(parsed.settings || {}) },
        schedules: Array.isArray(parsed.schedules) ? parsed.schedules : [],
      };
    }
  } catch (err) {
    console.error('[store] Failed to read db.json, using defaults:', err.message);
  }
  return structuredClone(DEFAULT_DB);
}

function saveDb() {
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export const store = {
  getUsers: () => state.users,
  findUserByUsername: (username) =>
    state.users.find((u) => u.username.toLowerCase() === username.toLowerCase()),
  findUserById: (id) => state.users.find((u) => u.id === id),
  addUser: (user) => {
    state.users.push(user);
    saveDb();
    return user;
  },
  updateUser: (id, patch) => {
    const idx = state.users.findIndex((u) => u.id === id);
    if (idx === -1) return null;
    state.users[idx] = { ...state.users[idx], ...patch };
    saveDb();
    return state.users[idx];
  },

  getServers: () => state.servers,
  getServer: (id) => state.servers.find((s) => s.id === id),
  addServer: (server) => {
    state.servers.push(server);
    saveDb();
    return server;
  },
  updateServer: (id, patch) => {
    const idx = state.servers.findIndex((s) => s.id === id);
    if (idx === -1) return null;
    state.servers[idx] = { ...state.servers[idx], ...patch };
    saveDb();
    return state.servers[idx];
  },
  deleteServer: (id) => {
    state.servers = state.servers.filter((s) => s.id !== id);
    state.backupHistory = state.backupHistory.filter((b) => b.serverId !== id);
    state.schedules = state.schedules.filter((t) => t.serverId !== id);
    saveDb();
  },

  getSettings: () => state.settings,
  updateSettings: (patch) => {
    state.settings = { ...state.settings, ...patch };
    saveDb();
    return state.settings;
  },

  getBackups: (serverId) =>
    serverId
      ? state.backupHistory.filter((b) => b.serverId === serverId)
      : state.backupHistory,
  addBackup: (record) => {
    state.backupHistory.unshift(record);
    saveDb();
    return record;
  },
  deleteBackupRecord: (backupId) => {
    state.backupHistory = state.backupHistory.filter((b) => b.id !== backupId);
    saveDb();
  },

  getSchedules: (serverId) =>
    serverId
      ? state.schedules.filter((t) => t.serverId === serverId)
      : state.schedules,
  getSchedule: (taskId) => state.schedules.find((t) => t.id === taskId),
  addSchedule: (task) => {
    state.schedules.push(task);
    saveDb();
    return task;
  },
  updateSchedule: (taskId, patch) => {
    const idx = state.schedules.findIndex((t) => t.id === taskId);
    if (idx === -1) return null;
    state.schedules[idx] = { ...state.schedules[idx], ...patch };
    saveDb();
    return state.schedules[idx];
  },
  deleteSchedule: (taskId) => {
    state.schedules = state.schedules.filter((t) => t.id !== taskId);
    saveDb();
  },
};
