import fs from 'node:fs';
import path from 'node:path';

function resolveServerPath(serverDir, relPath = '') {
  const root = path.resolve(serverDir);
  const cleaned = (relPath || '').replace(/^\/+/, '');
  const target = path.resolve(root, cleaned);
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw new Error('Invalid path outside server directory');
  }
  return target;
}

export function listFiles(serverDir, relPath = '') {
  const target = resolveServerPath(serverDir, relPath);
  if (!fs.existsSync(target)) {
    throw new Error('Directory not found');
  }
  const entries = fs.readdirSync(target, { withFileTypes: true });
  const items = entries
    .map((e) => {
      const full = path.join(target, e.name);
      let stat;
      try {
        stat = fs.statSync(full);
      } catch {
        return null;
      }
      return {
        name: e.name,
        path: path.relative(serverDir, full).split(path.sep).join('/'),
        isDirectory: e.isDirectory(),
        size: e.isDirectory() ? 0 : stat.size,
        modifiedAt: stat.mtime.toISOString(),
      };
    })
    .filter(Boolean)
    .sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

  return {
    path: path.relative(serverDir, target).split(path.sep).join('/'),
    items,
  };
}

export function readTextFile(serverDir, relPath) {
  const target = resolveServerPath(serverDir, relPath);
  if (!fs.existsSync(target)) throw new Error('File not found');
  const stat = fs.statSync(target);
  if (stat.isDirectory()) throw new Error('Cannot read a directory');
  if (stat.size > 2 * 1024 * 1024) {
    throw new Error('File too large to edit in browser (>2 MB)');
  }
  return fs.readFileSync(target, 'utf8');
}

export function writeTextFile(serverDir, relPath, content) {
  const target = resolveServerPath(serverDir, relPath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content ?? '', 'utf8');
}

export function createFolder(serverDir, relPath) {
  const target = resolveServerPath(serverDir, relPath);
  fs.mkdirSync(target, { recursive: true });
}

export function deleteEntry(serverDir, relPath) {
  const target = resolveServerPath(serverDir, relPath);
  if (target === path.resolve(serverDir)) {
    throw new Error('Cannot delete server root directory');
  }
  if (!fs.existsSync(target)) throw new Error('Entry not found');
  fs.rmSync(target, { recursive: true, force: true });
}

export function renameEntry(serverDir, oldRelPath, newRelPath) {
  const src = resolveServerPath(serverDir, oldRelPath);
  const dst = resolveServerPath(serverDir, newRelPath);
  if (!fs.existsSync(src)) throw new Error('Source not found');
  fs.renameSync(src, dst);
}

export function readServerProperties(serverDir) {
  const propFile = path.join(serverDir, 'server.properties');
  const props = {};
  if (!fs.existsSync(propFile)) return props;
  const lines = fs.readFileSync(propFile, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    props[key] = val;
  }
  return props;
}

export function writeServerProperties(serverDir, updates) {
  const propFile = path.join(serverDir, 'server.properties');
  const existing = readServerProperties(serverDir);
  const merged = { ...existing, ...updates };
  const lines = ['# Minecraft server properties (managed by CraftDeck)'];
  for (const [key, val] of Object.entries(merged)) {
    if (key) lines.push(`${key}=${val}`);
  }
  fs.writeFileSync(propFile, lines.join('\n') + '\n', 'utf8');
  return merged;
}

export function getUploadTargetPath(serverDir, relDir, filename) {
  const dir = resolveServerPath(serverDir, relDir);
  fs.mkdirSync(dir, { recursive: true });
  const safeName = path.basename(filename);
  return resolveServerPath(serverDir, path.join(relDir || '', safeName));
}
