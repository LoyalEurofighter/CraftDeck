import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const USER_AGENT = 'CraftDeck/1.1.0 (Minecraft Server Manager)';

function getAddonDir(server, mode = 'auto') {
  let folder;
  if (mode === 'mod' || mode === 'mods') {
    folder = 'mods';
  } else if (mode === 'plugin' || mode === 'plugins') {
    folder = 'plugins';
  } else {
    folder = ['fabric', 'forge', 'neoforge', 'quilt'].includes(server.type)
      ? 'mods'
      : 'plugins';
  }
  const dir = path.join(server.dir, folder);
  fs.mkdirSync(dir, { recursive: true });
  return { dir, folder };
}

export async function searchModrinth({
  query = '',
  version = '',
  mode = 'plugin', // 'plugin' | 'mod'
  loader = '',
  category = '',
  offset = 0,
  limit = 24,
}) {
  const facets = [];
  if (mode === 'mod') {
    facets.push(['project_type:mod']);
    if (loader) {
      facets.push([`categories:${loader}`]);
    } else {
      facets.push(['categories:fabric', 'categories:neoforge', 'categories:forge', 'categories:quilt']);
    }
  } else {
    facets.push(['project_type:plugin']);
    if (loader) {
      facets.push([`categories:${loader}`]);
    } else {
      facets.push(['categories:paper', 'categories:spigot', 'categories:bukkit', 'categories:purpur', 'categories:folia', 'categories:velocity']);
    }
  }

  if (version) {
    facets.push([`versions:${version}`]);
  }
  if (category) {
    facets.push([`categories:${category}`]);
  }

  const params = new URLSearchParams({
    query: query.trim(),
    facets: JSON.stringify(facets),
    limit: String(Math.min(40, Math.max(1, Number(limit) || 24))),
    offset: String(Math.max(0, Number(offset) || 0)),
    index: query.trim() ? 'relevance' : 'downloads',
  });

  const res = await fetch(`https://api.modrinth.com/v2/search?${params.toString()}`, {
    headers: { 'User-Agent': USER_AGENT },
  });
  if (!res.ok) {
    throw new Error(`Modrinth search failed (HTTP ${res.status})`);
  }
  const data = await res.json();

  return {
    source: 'modrinth',
    mode,
    total: data.total_hits || 0,
    hits: (data.hits || []).map((h) => ({
      id: h.project_id,
      slug: h.slug,
      name: h.title,
      description: h.description,
      author: h.author,
      downloads: h.downloads,
      iconUrl: h.icon_url,
      categories: h.categories || [],
      versions: h.versions || [],
      source: 'modrinth',
      mode,
      url: `https://modrinth.com/${mode === 'mod' ? 'mod' : 'plugin'}/${h.slug}`,
    })),
  };
}

export async function searchHangar({ query = '', version = '', offset = 0, limit = 24 }) {
  const params = new URLSearchParams({
    limit: String(Math.min(25, Math.max(1, Number(limit) || 24))),
    offset: String(Math.max(0, Number(offset) || 0)),
    sort: query.trim() ? '-stars' : '-downloads',
    platform: 'PAPER',
  });
  if (query.trim()) params.set('q', query.trim());
  if (version) params.set('platformVersion', version);

  const res = await fetch(`https://hangar.papermc.io/api/v1/projects?${params.toString()}`, {
    headers: { 'User-Agent': USER_AGENT },
  });
  if (!res.ok) {
    throw new Error(`Hangar search failed (HTTP ${res.status})`);
  }
  const data = await res.json();

  return {
    source: 'hangar',
    mode: 'plugin',
    total: data.pagination?.count || 0,
    hits: (data.result || []).map((p) => ({
      id: `${p.namespace?.owner}/${p.namespace?.slug}`,
      slug: p.namespace?.slug,
      name: p.name,
      description: p.description,
      author: p.namespace?.owner,
      downloads: p.stats?.downloads || 0,
      iconUrl: p.avatarUrl,
      categories: p.category ? [p.category] : [],
      versions: [],
      source: 'hangar',
      mode: 'plugin',
      url: `https://hangar.papermc.io/${p.namespace?.owner}/${p.namespace?.slug}`,
    })),
  };
}

export async function installFromModrinth(server, projectId, { mcVersion, mode = 'plugin', loader = '' } = {}) {
  const loaders =
    mode === 'mod'
      ? loader
        ? [loader]
        : ['fabric', 'neoforge', 'forge', 'quilt'].includes(server.type)
        ? [server.type]
        : ['fabric', 'neoforge', 'forge', 'quilt']
      : loader
      ? [loader]
      : ['paper', 'purpur', 'spigot', 'bukkit', 'folia', 'velocity'];

  const params = new URLSearchParams({
    loaders: JSON.stringify(loaders),
  });
  if (mcVersion || server.version) {
    params.set('game_versions', JSON.stringify([mcVersion || server.version]));
  }

  let res = await fetch(
    `https://api.modrinth.com/v2/project/${encodeURIComponent(projectId)}/version?${params.toString()}`,
    { headers: { 'User-Agent': USER_AGENT } }
  );
  let versions = res.ok ? await res.json() : [];

  if (!versions.length) {
    const fallbackParams = new URLSearchParams({
      loaders: JSON.stringify(loaders),
    });
    res = await fetch(
      `https://api.modrinth.com/v2/project/${encodeURIComponent(projectId)}/version?${fallbackParams.toString()}`,
      { headers: { 'User-Agent': USER_AGENT } }
    );
    versions = res.ok ? await res.json() : [];
  }

  if (!versions.length) {
    throw new Error(`No compatible ${loaders.join('/')} build found for this project`);
  }

  const chosen = versions[0];
  const file =
    chosen.files?.find((f) => f.primary) ||
    chosen.files?.find((f) => f.filename.endsWith('.jar')) ||
    chosen.files?.[0];

  if (!file?.url) {
    throw new Error('No downloadable JAR file found in Modrinth version');
  }

  return downloadAddonFile(server, file.url, file.filename, mode);
}

export async function installFromHangar(server, projectId) {
  const [owner, slug] = projectId.split('/');
  if (!owner || !slug) throw new Error('Invalid Hangar project ID');

  const res = await fetch(
    `https://hangar.papermc.io/api/v1/projects/${encodeURIComponent(owner)}/${encodeURIComponent(slug)}/versions?limit=10&platform=PAPER`,
    { headers: { 'User-Agent': USER_AGENT } }
  );
  if (!res.ok) throw new Error(`Failed to fetch Hangar versions (HTTP ${res.status})`);
  const data = await res.json();
  const versions = data.result || [];
  if (!versions.length) throw new Error('No Paper versions available on Hangar');

  const latest = versions[0];
  const dl = latest.downloads?.PAPER;
  const downloadUrl = dl?.downloadUrl || dl?.externalUrl;
  const filename = dl?.fileInfo?.name || `${slug}-${latest.name}.jar`;

  if (!downloadUrl) {
    throw new Error('No direct download URL available for this Hangar plugin');
  }

  return downloadAddonFile(server, downloadUrl, filename, 'plugin');
}

async function downloadAddonFile(server, url, rawFilename, mode) {
  const { dir, folder } = getAddonDir(server, mode);
  const safeName = path.basename(rawFilename).replace(/[^a-zA-Z0-9._-]/g, '_');
  const destPath = path.join(dir, safeName);

  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok || !res.body) {
    throw new Error(`Download failed (HTTP ${res.status})`);
  }

  const tmpPath = `${destPath}.downloading`;
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmpPath));
  fs.renameSync(tmpPath, destPath);

  const stat = fs.statSync(destPath);
  return {
    name: safeName,
    folder,
    size: stat.size,
    enabled: !safeName.endsWith('.disabled'),
    modifiedAt: stat.mtime.toISOString(),
  };
}

export function listInstalledAddons(server, mode = 'plugin') {
  const { dir, folder } = getAddonDir(server, mode);
  if (!fs.existsSync(dir)) return { folder, items: [] };

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const items = entries
    .filter(
      (e) =>
        e.isFile() &&
        (e.name.endsWith('.jar') || e.name.endsWith('.jar.disabled'))
    )
    .map((e) => {
      const fullPath = path.join(dir, e.name);
      const stat = fs.statSync(fullPath);
      return {
        name: e.name,
        enabled: e.name.endsWith('.jar'),
        size: stat.size,
        modifiedAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return { folder, items };
}

export function toggleAddon(server, filename, mode = 'plugin') {
  const { dir } = getAddonDir(server, mode);
  const safe = path.basename(filename);
  const fullPath = path.join(dir, safe);
  if (!fs.existsSync(fullPath)) throw new Error('File not found');

  let newName;
  if (safe.endsWith('.jar.disabled')) {
    newName = safe.slice(0, -'.disabled'.length);
  } else if (safe.endsWith('.jar')) {
    newName = `${safe}.disabled`;
  } else {
    throw new Error('Not a valid JAR file');
  }

  fs.renameSync(fullPath, path.join(dir, newName));
  return { name: newName, enabled: newName.endsWith('.jar') };
}

export function deleteAddon(server, filename, mode = 'plugin') {
  const { dir } = getAddonDir(server, mode);
  const safe = path.basename(filename);
  const fullPath = path.join(dir, safe);
  if (!fs.existsSync(fullPath)) throw new Error('File not found');
  fs.unlinkSync(fullPath);
}
