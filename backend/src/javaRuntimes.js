import fs from 'node:fs';
import path from 'node:path';

function findJvmBinary(major) {
  const envVar = process.env[`JAVA_${major}_BIN`];
  if (envVar && fs.existsSync(envVar)) return envVar;

  // Check standard Adoptium / Temurin / Debian JVM directories
  const jvmRoots = ['/usr/lib/jvm', '/opt/java'];
  for (const root of jvmRoots) {
    if (!fs.existsSync(root)) continue;
    try {
      const entries = fs.readdirSync(root);
      for (const entry of entries) {
        const lower = entry.toLowerCase();
        const matches =
          lower.includes(`-${major}-`) ||
          lower.includes(`-${major}.`) ||
          lower.endsWith(`-${major}`) ||
          lower === `java-${major}-openjdk` ||
          lower === `openjdk-${major}`;
        if (!matches) continue;
        const candidate = path.join(root, entry, 'bin', 'java');
        if (fs.existsSync(candidate)) return candidate;
      }
    } catch {
      // ignore unreadable dirs
    }
  }

  // Fallback for eclipse-temurin base image default location (Java 21)
  if (major === 21 && fs.existsSync('/opt/java/openjdk/bin/java')) {
    return '/opt/java/openjdk/bin/java';
  }

  return null;
}

export function listJavaRuntimes() {
  const runtimes = [];
  for (const major of [21, 17, 8]) {
    const bin = findJvmBinary(major);
    if (bin) {
      runtimes.push({
        id: String(major),
        label: `Java ${major}`,
        bin,
      });
    }
  }

  if (runtimes.length === 0) {
    runtimes.push({
      id: 'system',
      label: 'System Default Java',
      bin: 'java',
    });
  }

  return runtimes;
}

export function inferRecommendedJava(mcVersion = '', serverType = '') {
  if (serverType === 'velocity') return '21';

  const match = String(mcVersion || '').match(/^1\.(\d+)(?:\.(\d+))?/);
  if (!match) return '21';

  const minor = Number(match[1]);
  const patch = Number(match[2] || 0);

  if (minor > 20 || (minor === 20 && patch >= 5)) return '21';
  if (minor >= 17) return '17';
  return '8';
}

export function resolveJavaBin(javaVersion = 'auto', mcVersion = '', serverType = '') {
  const runtimes = listJavaRuntimes();
  const byId = new Map(runtimes.map((r) => [r.id, r]));

  const desired =
    !javaVersion || javaVersion === 'auto'
      ? inferRecommendedJava(mcVersion, serverType)
      : String(javaVersion);

  if (byId.has(desired)) {
    const rt = byId.get(desired);
    return { bin: rt.bin, resolvedVersion: rt.id, label: rt.label };
  }

  // Graceful fallback order: 21 -> 17 -> 8 -> first available -> 'java'
  for (const fallbackId of ['21', '17', '8', 'system']) {
    if (byId.has(fallbackId)) {
      const rt = byId.get(fallbackId);
      return {
        bin: rt.bin,
        resolvedVersion: rt.id,
        label: `${rt.label} (fallback from Java ${desired})`,
      };
    }
  }

  return { bin: 'java', resolvedVersion: 'system', label: 'System Java' };
}
