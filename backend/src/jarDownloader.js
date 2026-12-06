import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const USER_AGENT = 'CraftDeck/1.0.0 (Minecraft Server Manager)';

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.json();
}

export async function getAvailableVersions(type) {
  switch (type) {
    case 'paper': {
      const data = await fetchJson('https://api.papermc.io/v2/projects/paper');
      return [...(data.versions || [])].reverse().slice(0, 30);
    }
    case 'purpur': {
      const data = await fetchJson('https://api.purpurmc.org/v2/purpur');
      return [...(data.versions || [])].reverse().slice(0, 30);
    }
    case 'vanilla': {
      const data = await fetchJson(
        'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'
      );
      return (data.versions || [])
        .filter((v) => v.type === 'release')
        .map((v) => v.id)
        .slice(0, 30);
    }
    case 'fabric': {
      const data = await fetchJson('https://meta.fabricmc.net/v2/versions/game');
      return (data || [])
        .filter((v) => v.stable)
        .map((v) => v.version)
        .slice(0, 30);
    }
    default:
      return ['1.21.4', '1.21.1', '1.20.6', '1.20.4'];
  }
}

export async function downloadServerJar(type, version, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  let downloadUrl;
  let jarName = 'server.jar';

  if (type === 'paper') {
    const buildsData = await fetchJson(
      `https://api.papermc.io/v2/projects/paper/versions/${encodeURIComponent(version)}/builds`
    );
    const builds = buildsData.builds || [];
    if (!builds.length) throw new Error(`No Paper builds found for ${version}`);
    const latest = builds[builds.length - 1];
    const fileName = latest.downloads.application.name;
    downloadUrl = `https://api.papermc.io/v2/projects/paper/versions/${encodeURIComponent(
      version
    )}/builds/${latest.build}/downloads/${encodeURIComponent(fileName)}`;
    jarName = 'server.jar';
  } else if (type === 'purpur') {
    downloadUrl = `https://api.purpurmc.org/v2/purpur/${encodeURIComponent(
      version
    )}/latest/download`;
    jarName = 'server.jar';
  } else if (type === 'vanilla') {
    const manifest = await fetchJson(
      'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'
    );
    const entry = (manifest.versions || []).find((v) => v.id === version);
    if (!entry) throw new Error(`Vanilla version ${version} not found`);
    const meta = await fetchJson(entry.url);
    if (!meta.downloads?.server?.url) {
      throw new Error(`No server jar available for Vanilla ${version}`);
    }
    downloadUrl = meta.downloads.server.url;
    jarName = 'server.jar';
  } else if (type === 'fabric') {
    const loaders = await fetchJson('https://meta.fabricmc.net/v2/versions/loader');
    const installers = await fetchJson('https://meta.fabricmc.net/v2/versions/installer');
    const loaderVer = loaders.find((l) => l.stable)?.version || loaders[0]?.version;
    const installerVer = installers.find((i) => i.stable)?.version || installers[0]?.version;
    if (!loaderVer || !installerVer) {
      throw new Error('Could not resolve Fabric loader/installer versions');
    }
    downloadUrl = `https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(
      version
    )}/${encodeURIComponent(loaderVer)}/${encodeURIComponent(installerVer)}/server/jar`;
    jarName = 'server.jar';
  } else {
    return null; // Custom JAR uploaded manually
  }

  const destPath = path.join(destDir, jarName);
  const res = await fetch(downloadUrl, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok || !res.body) {
    throw new Error(`Failed to download ${type} ${version} JAR (HTTP ${res.status})`);
  }

  const tmpPath = `${destPath}.downloading`;
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmpPath));
  fs.renameSync(tmpPath, destPath);
  return jarName;
}
