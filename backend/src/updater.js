import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.js';

const USER_AGENT = 'CraftDeck/1.1.0 (AutoUpdater)';

export const GITHUB_REPO = process.env.GITHUB_REPO || 'loyaleurofighter/craftdeck';
export const GITHUB_BRANCH = process.env.GITHUB_BRANCH || 'main';
export const BUILD_COMMIT = process.env.BUILD_COMMIT || 'unknown';

const TRIGGER_FILE = path.join(DATA_DIR, '.trigger-update');
const STATUS_FILE = path.join(DATA_DIR, '.update-status.json');
const LOG_FILE = path.join(DATA_DIR, 'updater.log');

export async function checkUpdateStatus() {
  let hostStatus = null;
  try {
    if (fs.existsSync(STATUS_FILE)) {
      hostStatus = JSON.parse(fs.readFileSync(STATUS_FILE, 'utf8'));
    }
  } catch {
    // ignore
  }

  let recentLog = '';
  try {
    if (fs.existsSync(LOG_FILE)) {
      const lines = fs.readFileSync(LOG_FILE, 'utf8').trim().split(/\r?\n/);
      recentLog = lines.slice(-15).join('\n');
    }
  } catch {
    // ignore
  }

  let latestCommit = null;
  let latestMessage = null;
  let latestDate = null;
  let checkError = null;

  try {
    const res = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO}/commits/${encodeURIComponent(GITHUB_BRANCH)}`,
      { headers: { 'User-Agent': USER_AGENT, Accept: 'application/vnd.github+json' } }
    );
    if (res.ok) {
      const data = await res.json();
      latestCommit = (data.sha || '').slice(0, 7);
      latestMessage = (data.commit?.message || '').split('\n')[0];
      latestDate = data.commit?.committer?.date || null;
    } else {
      checkError = `GitHub API returned HTTP ${res.status} (if repo is private, host auto-updater still works via SSH/git)`;
    }
  } catch (err) {
    checkError = err.message;
  }

  const currentCommit =
    BUILD_COMMIT !== 'unknown'
      ? BUILD_COMMIT.slice(0, 7)
      : hostStatus?.currentCommit || 'unknown';

  const updateAvailable = Boolean(
    latestCommit &&
      currentCommit !== 'unknown' &&
      latestCommit !== currentCommit
  );

  return {
    repo: GITHUB_REPO,
    branch: GITHUB_BRANCH,
    currentCommit,
    latestCommit,
    latestMessage,
    latestDate,
    updateAvailable,
    updatePending: fs.existsSync(TRIGGER_FILE),
    autoUpdaterActive: Boolean(hostStatus?.lastCheckedAt),
    hostStatus,
    recentLog,
    checkError,
  };
}

export function triggerHostUpdate() {
  fs.writeFileSync(
    TRIGGER_FILE,
    JSON.stringify({ requestedAt: new Date().toISOString() }),
    'utf8'
  );
  return {
    ok: true,
    message:
      'Update triggered! The host auto-updater will pull from GitHub and rebuild CraftDeck shortly.',
  };
}
