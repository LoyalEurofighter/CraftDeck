import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const HOME = os.homedir();

export const PORT = parseInt(process.env.PORT || '4040', 10);

// All server data lives under the user's home folder by default (never /var or /root)
export const DATA_DIR = path.resolve(
  process.env.DATA_DIR || path.join(HOME, 'minecraft', 'data')
);
export const SERVERS_DIR = path.resolve(
  process.env.SERVERS_DIR || path.join(HOME, 'minecraft', 'servers')
);
export const DEFAULT_BACKUPS_DIR = path.resolve(
  process.env.BACKUPS_DIR || path.join(HOME, 'minecraft', 'backups')
);

// Root directory exposed to the Backup Folder Picker so users can choose any folder inside their home directory
export const BACKUP_BROWSE_ROOT = path.resolve(
  process.env.BACKUP_BROWSE_ROOT || HOME
);

// Display path on host (informational for UI when running inside Docker)
export const HOST_HOME_DISPLAY = process.env.HOST_HOME_DISPLAY || HOME;
export const HOST_SERVERS_DISPLAY =
  process.env.HOST_SERVERS_DISPLAY || path.join(HOME, 'minecraft', 'servers');

// Ensure core directories exist
for (const dir of [DATA_DIR, SERVERS_DIR, DEFAULT_BACKUPS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

function getOrCreateJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16) {
    return process.env.JWT_SECRET;
  }
  const secretFile = path.join(DATA_DIR, 'jwt.secret');
  if (fs.existsSync(secretFile)) {
    return fs.readFileSync(secretFile, 'utf8').trim();
  }
  const secret = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(secretFile, secret, { mode: 0o600 });
  return secret;
}

export const JWT_SECRET = getOrCreateJwtSecret();
