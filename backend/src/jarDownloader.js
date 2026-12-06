import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const USER_AGENT = 'CraftDeck/1.1.0 (Minecraft Server Manager)';

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.json();
}

export const SERVER_PLATFORMS = [
  { id: 'paper', label: 'Paper', category: 'plugins', desc: 'High-performance Spigot/Bukkit fork' },
  { id: 'purpur', label: 'Purpur', category: 'plugins', desc: 'Paper fork with extra gameplay tweaks' },
  { id: 'folia', label: 'Folia', category: 'plugins', desc: 'Multithreaded Paper fork for large servers' },
  { id: 'velocity', label: 'Velocity', category: 'proxy', desc: 'Modern high-performance Minecraft proxy' },
  { id: 'vanilla', label: 'Vanilla', category: 'vanilla', desc: 'Official Mojang Minecraft server' },
  { id: 'fabric', label: 'Fabric', category: 'mods', desc: 'Lightweight, fast-updating mod loader' },
  { id: 'neoforge', label: 'NeoForge', category: 'mods', desc: 'Modern Forge successor (1.20.2+)' },
  { id: 'forge', label: 'Forge', category: 'mods', desc: 'Classic modded Minecraft loader' },
  { id: 'quilt', label: 'Quilt', category: 'mods', desc: 'Community Fabric-compatible mod loader' },
  { id: 'custom', label: 'Custom JAR', category: 'custom', desc: 'Upload your own server.jar' },
];

export async function getAvailableVersions(type, includeSnapshots = false) {
  switch (type) {
    case 'paper': {
      const data = await fetchJson('https://api.papermc.io/v2/projects/paper');
      return [...(data.versions || [])].reverse();
    }
    case 'folia': {
      const data = await fetchJson('https://api.papermc.io/v2/projects/folia');
      return [...(data.versions || [])].reverse();
    }
    case 'velocity': {
      const data = await fetchJson('https://api.papermc.io/v2/projects/velocity');
      return [...(data.versions || [])].reverse();
    }
    case 'purpur': {
      const data = await fetchJson('https://api.purpurmc.org/v2/purpur');
      return [...(data.versions || [])].reverse();
    }
    case 'vanilla': {
      const data = await fetchJson(
        'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'
      );
      return (data.versions || [])
        .filter((v) => includeSnapshots || v.type === 'release')
        .map((v) => v.id);
    }
    case 'fabric': {
      const data = await fetchJson('https://meta.fabricmc.net/v2/versions/game');
      return (data || [])
        .filter((v) => includeSnapshots || v.stable)
        .map((v) => v.version);
    }
    case 'quilt': {
      const data = await fetchJson('https://meta.quiltmc.org/v3/versions/game');
      return (data || [])
        .filter((v) => includeSnapshots || v.stable)
        .map((v) => v.version);
    }
    case 'neoforge': {
      const data = await fetchJson(
        'https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge'
      );
      const versions = data.versions || [];
      // Map NeoForge version like 21.4.123-beta -> MC 1.21.4
      const mcVersions = new Set();
      for (const v of [...versions].reverse()) {
        const m = v.match(/^(\d+)\.(\d+)\./);
        if (m) mcVersions.add(`1.${m[1]}.${m[2]}`);
      }
      return Array.from(mcVersions);
    }
    case 'forge': {
      const data = await fetchJson(
        'https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json'
      );
      const promos = data.promos || {};
      const mcVersions = new Set();
      for (const key of Object.keys(promos)) {
        const ver = key.replace(/-(recommended|latest)$/, '');
        if (/^1\.\d+/.test(ver)) mcVersions.add(ver);
      }
      return Array.from(mcVersions).sort((a, b) =>
        b.localeCompare(a, undefined, { numeric: true })
      );
    }
    default:
      return ['1.21.4', '1.21.1', '1.20.6', '1.20.4', '1.20.1', '1.19.4', '1.18.2', '1.16.5', '1.12.2'];
  }
}

async function downloadPaperFamilyJar(project, version, destDir) {
  const buildsData = await fetchJson(
    `https://api.papermc.io/v2/projects/${project}/versions/${encodeURIComponent(version)}/builds`
  );
  const builds = buildsData.builds || [];
  if (!builds.length) throw new Error(`No ${project} builds found for ${version}`);
  const latest = builds[builds.length - 1];
  const fileName = latest.downloads.application.name;
  const downloadUrl = `https://api.papermc.io/v2/projects/${project}/versions/${encodeURIComponent(
    version
  )}/builds/${latest.build}/downloads/${encodeURIComponent(fileName)}`;
  return streamToFile(downloadUrl, path.join(destDir, 'server.jar'), 'server.jar');
}

async function streamToFile(downloadUrl, destPath, jarName) {
  const res = await fetch(downloadUrl, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok || !res.body) {
    throw new Error(`Failed to download JAR (HTTP ${res.status})`);
  }
  const tmpPath = `${destPath}.downloading`;
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmpPath));
  fs.renameSync(tmpPath, destPath);
  return jarName;
}

export async function downloadServerJar(type, version, destDir) {
  fs.mkdirSync(destDir, { recursive: true });

  if (type === 'paper' || type === 'folia' || type === 'velocity') {
    return downloadPaperFamilyJar(type, version, destDir);
  }

  if (type === 'purpur') {
    const downloadUrl = `https://api.purpurmc.org/v2/purpur/${encodeURIComponent(
      version
    )}/latest/download`;
    return streamToFile(downloadUrl, path.join(destDir, 'server.jar'), 'server.jar');
  }

  if (type === 'vanilla') {
    const manifest = await fetchJson(
      'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'
    );
    const entry = (manifest.versions || []).find((v) => v.id === version);
    if (!entry) throw new Error(`Vanilla version ${version} not found`);
    const meta = await fetchJson(entry.url);
    if (!meta.downloads?.server?.url) {
      throw new Error(`No server jar available for Vanilla ${version}`);
    }
    return streamToFile(meta.downloads.server.url, path.join(destDir, 'server.jar'), 'server.jar');
  }

  if (type === 'fabric') {
    const loaders = await fetchJson('https://meta.fabricmc.net/v2/versions/loader');
    const installers = await fetchJson('https://meta.fabricmc.net/v2/versions/installer');
    const loaderVer = loaders.find((l) => l.stable)?.version || loaders[0]?.version;
    const installerVer = installers.find((i) => i.stable)?.version || installers[0]?.version;
    if (!loaderVer || !installerVer) {
      throw new Error('Could not resolve Fabric loader/installer versions');
    }
    const downloadUrl = `https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(
      version
    )}/${encodeURIComponent(loaderVer)}/${encodeURIComponent(installerVer)}/server/jar`;
    return streamToFile(downloadUrl, path.join(destDir, 'server.jar'), 'server.jar');
  }

  if (type === 'quilt') {
    const installers = await fetchJson('https://meta.quiltmc.org/v3/versions/installer');
    const latest = installers?.[0];
    if (!latest?.url) throw new Error('Could not resolve Quilt installer');
    return streamToFile(latest.url, path.join(destDir, 'quilt-installer.jar'), 'quilt-installer.jar');
  }

  if (type === 'neoforge') {
    const data = await fetchJson(
      'https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge'
    );
    const shortPrefix = version.replace(/^1\./, '') + '.';
    const matching = (data.versions || []).filter((v) => v.startsWith(shortPrefix));
    const chosen = matching[matching.length - 1];
    if (!chosen) throw new Error(`No NeoForge release found for MC ${version}`);
    const url = `https://maven.neoforged.net/releases/net/neoforged/neoforge/${chosen}/neoforge-${chosen}-installer.jar`;
    return streamToFile(url, path.join(destDir, 'neoforge-installer.jar'), 'neoforge-installer.jar');
  }

  if (type === 'forge') {
    const data = await fetchJson(
      'https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json'
    );
    const promos = data.promos || {};
    const forgeVer = promos[`${version}-recommended`] || promos[`${version}-latest`];
    if (!forgeVer) throw new Error(`No Forge release found for MC ${version}`);
    const fullVer = `${version}-${forgeVer}`;
    const url = `https://maven.minecraftforge.net/net/minecraftforge/forge/${fullVer}/forge-${fullVer}-installer.jar`;
    return streamToFile(url, path.join(destDir, 'forge-installer.jar'), 'forge-installer.jar');
  }

  return null;
}
