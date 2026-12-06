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

const CONFIG_EXTENSIONS = new Set([
  '.yml',
  '.yaml',
  '.json',
  '.toml',
  '.properties',
  '.conf',
  '.cfg',
  '.ini',
  '.txt',
]);

function collectConfigFiles(rootDir, serverDir, maxDepth = 4, depth = 0, out = []) {
  if (depth > maxDepth || !fs.existsSync(rootDir)) return out;
  let entries;
  try {
    entries = fs.readdirSync(rootDir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    const full = path.join(rootDir, e.name);
    if (e.isDirectory()) {
      collectConfigFiles(full, serverDir, maxDepth, depth + 1, out);
    } else if (e.isFile()) {
      const ext = path.extname(e.name).toLowerCase();
      if (!CONFIG_EXTENSIONS.has(ext)) continue;
      try {
        const stat = fs.statSync(full);
        if (stat.size > 2 * 1024 * 1024) continue;
        out.push({
          name: e.name,
          relPath: path.relative(serverDir, full).split(path.sep).join('/'),
          subPath: path.relative(rootDir, full).split(path.sep).join('/'),
          size: stat.size,
          modifiedAt: stat.mtime.toISOString(),
        });
      } catch {
        // ignore unreadable file
      }
    }
  }
  return out;
}

export function listPluginConfigs(serverDir) {
  const groups = [];

  // 1. Scan plugins/<PluginName>/...
  const pluginsDir = path.join(serverDir, 'plugins');
  if (fs.existsSync(pluginsDir)) {
    const entries = fs.readdirSync(pluginsDir, { withFileTypes: true });
    for (const e of entries) {
      if (!e.isDirectory() || e.name.startsWith('.')) continue;
      const pluginFolder = path.join(pluginsDir, e.name);
      const files = collectConfigFiles(pluginFolder, serverDir, 3);
      if (files.length > 0) {
        files.sort((a, b) => a.relPath.localeCompare(b.relPath));
        groups.push({
          name: e.name,
          source: 'plugins',
          files,
        });
      }
    }
  }

  // 2. Scan config/ (Fabric / Forge / NeoForge mod configs + Paper/Purpur root config/)
  const configDir = path.join(serverDir, 'config');
  if (fs.existsSync(configDir)) {
    const entries = fs.readdirSync(configDir, { withFileTypes: true });
    const rootFiles = [];
    for (const e of entries) {
      if (e.name.startsWith('.')) continue;
      const full = path.join(configDir, e.name);
      if (e.isDirectory()) {
        const files = collectConfigFiles(full, serverDir, 3);
        if (files.length > 0) {
          files.sort((a, b) => a.relPath.localeCompare(b.relPath));
          groups.push({
            name: e.name,
            source: 'config',
            files,
          });
        }
      } else if (e.isFile()) {
        const ext = path.extname(e.name).toLowerCase();
        if (CONFIG_EXTENSIONS.has(ext)) {
          try {
            const stat = fs.statSync(full);
            if (stat.size <= 2 * 1024 * 1024) {
              rootFiles.push({
                name: e.name,
                relPath: path.relative(serverDir, full).split(path.sep).join('/'),
                subPath: e.name,
                size: stat.size,
                modifiedAt: stat.mtime.toISOString(),
              });
            }
          } catch {
            // ignore
          }
        }
      }
    }
    if (rootFiles.length > 0) {
      rootFiles.sort((a, b) => a.name.localeCompare(b.name));
      groups.push({
        name: 'Server & Mod Configs (/config)',
        source: 'config',
        files: rootFiles,
      });
    }
  }

  // 3. Root server YAML configs (bukkit.yml, spigot.yml, purpur.yml, etc.)
  const rootConfigs = ['bukkit.yml', 'spigot.yml', 'purpur.yml', 'paper.yml', 'commands.yml', 'permissions.yml', 'velocity.toml'];
  const foundRoot = [];
  for (const fname of rootConfigs) {
    const full = path.join(serverDir, fname);
    if (fs.existsSync(full)) {
      try {
        const stat = fs.statSync(full);
        foundRoot.push({
          name: fname,
          relPath: fname,
          subPath: fname,
          size: stat.size,
          modifiedAt: stat.mtime.toISOString(),
        });
      } catch {
        // ignore
      }
    }
  }
  if (foundRoot.length > 0) {
    groups.unshift({
      name: 'Core Server Configs',
      source: 'root',
      files: foundRoot,
    });
  }

  groups.sort((a, b) => {
    if (a.source === 'root' && b.source !== 'root') return -1;
    if (b.source === 'root' && a.source !== 'root') return 1;
    return a.name.localeCompare(b.name);
  });

  return { groups };
}
