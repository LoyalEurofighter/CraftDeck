import React, { useEffect, useState } from 'react';
import { X, Sparkles, FolderOpen, AlertTriangle } from 'lucide-react';
import { api } from '../api.js';
import FolderPickerModal from './FolderPickerModal.jsx';

const DEFAULT_PLATFORMS = [
  { id: 'paper', label: 'Paper', category: 'plugins', desc: 'Fastest for plugins' },
  { id: 'purpur', label: 'Purpur', category: 'plugins', desc: 'Paper + gameplay tweaks' },
  { id: 'folia', label: 'Folia', category: 'plugins', desc: 'Multithreaded Paper fork' },
  { id: 'velocity', label: 'Velocity', category: 'proxy', desc: 'Modern network proxy' },
  { id: 'vanilla', label: 'Vanilla', category: 'vanilla', desc: 'Official Mojang server' },
  { id: 'fabric', label: 'Fabric', category: 'mods', desc: 'Lightweight mod loader' },
  { id: 'neoforge', label: 'NeoForge', category: 'mods', desc: 'Modern Forge (1.20.2+)' },
  { id: 'forge', label: 'Forge', category: 'mods', desc: 'Classic modded loader' },
  { id: 'quilt', label: 'Quilt', category: 'mods', desc: 'Fabric-compatible loader' },
  { id: 'custom', label: 'Custom JAR', category: 'custom', desc: 'Upload your own JAR' },
];

export default function CreateServerModal({ onClose, onCreated }) {
  const [name, setName] = useState('Survival SMP');
  const [type, setType] = useState('paper');
  const [versions, setVersions] = useState(['1.21.4']);
  const [version, setVersion] = useState('1.21.4');
  const [versionSearch, setVersionSearch] = useState('');
  const [includeSnapshots, setIncludeSnapshots] = useState(false);
  const [port, setPort] = useState(25565);
  const [portInfo, setPortInfo] = useState(null);
  const [javaVersion, setJavaVersion] = useState('auto');
  const [javaRuntimes, setJavaRuntimes] = useState([]);
  const [minRamMb, setMinRamMb] = useState(1024);
  const [maxRamMb, setMaxRamMb] = useState(2048);
  const [aikarFlags, setAikarFlags] = useState(true);
  const [autoStart, setAutoStart] = useState(false);
  const [autoRestart, setAutoRestart] = useState(true);
  const [acceptEula, setAcceptEula] = useState(true);
  const [motd, setMotd] = useState('Welcome to our CraftDeck Server');
  const [backupDir, setBackupDir] = useState('');
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/servers/ports')
      .then((d) => {
        setPortInfo(d);
        if (d.nextAvailable) setPort(d.nextAvailable);
      })
      .catch(() => {});
    api('/api/system/java-runtimes')
      .then((d) => setJavaRuntimes(d.runtimes || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (type === 'custom') return;
    setLoadingVersions(true);
    api(`/api/versions/${type}?snapshots=${includeSnapshots}`)
      .then((d) => {
        if (d.versions?.length) {
          setVersions(d.versions);
          setVersion(d.versions[0]);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingVersions(false));
  }, [type, includeSnapshots]);

  const filteredVersions = versionSearch.trim()
    ? versions.filter((v) => v.toLowerCase().includes(versionSearch.trim().toLowerCase()))
    : versions;

  const portNum = Number(port);
  const conflictingServer = portInfo?.used?.find((u) => u.port === portNum);
  const outsideDefaultRange =
    portInfo?.defaultRange &&
    (portNum < portInfo.defaultRange.min || portNum > portInfo.defaultRange.max);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const { server } = await api('/api/servers', {
        method: 'POST',
        body: {
          name,
          type,
          version,
          port: Number(port),
          minRamMb: Number(minRamMb),
          maxRamMb: Number(maxRamMb),
          javaVersion,
          aikarFlags,
          autoStart,
          autoRestart,
          acceptEula,
          motd,
          backupDir,
        },
      });
      onCreated(server);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl card p-7 shadow-2xl my-8">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-claude-accent/15 text-claude-accent flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-2xl font-medium heading-serif text-claude-text">
                Create Minecraft Server
              </h2>
              <p className="text-xs text-claude-muted">
                Downloads official server software directly into your home folder
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-claude-elevated text-claude-muted">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-claude-muted mb-1.5">Server Name</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div>
              <label className="block text-xs font-medium text-claude-muted mb-1.5">Port</label>
              <input
                type="number"
                className="input"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                min={1024}
                max={65535}
                required
              />
              {conflictingServer && (
                <p className="text-[11px] text-rose-500 mt-1 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  Already used by &ldquo;{conflictingServer.serverName}&rdquo;
                </p>
              )}
              {!conflictingServer && outsideDefaultRange && (
                <p className="text-[11px] text-amber-500 mt-1 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  Outside default Docker range ({portInfo.defaultRange.min}–{portInfo.defaultRange.max})
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-claude-muted mb-2">
              Server Software ({DEFAULT_PLATFORMS.length} platforms)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {DEFAULT_PLATFORMS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setType(t.id)}
                  className={`p-2.5 rounded-xl border text-left transition ${
                    type === t.id
                      ? 'bg-claude-accent/15 border-claude-accent text-claude-text'
                      : 'bg-claude-elevated/50 border-claude-border text-claude-muted hover:border-claude-borderStrong hover:text-claude-text'
                  }`}
                >
                  <div className="font-semibold text-xs text-claude-text">{t.label}</div>
                  <div className="text-[10px] text-claude-faint mt-0.5 leading-tight">{t.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-claude-muted">
                  Version ({filteredVersions.length}) {loadingVersions && '...'}
                </label>
                {['vanilla', 'fabric', 'quilt'].includes(type) && (
                  <label className="flex items-center gap-1 text-[11px] text-claude-faint cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeSnapshots}
                      onChange={(e) => setIncludeSnapshots(e.target.checked)}
                      className="accent-claude-accent"
                    />
                    Snapshots
                  </label>
                )}
              </div>
              {type === 'custom' ? (
                <input className="input" value={version} onChange={(e) => setVersion(e.target.value)} />
              ) : (
                <div className="space-y-1.5">
                  <input
                    className="input py-1.5 text-xs"
                    placeholder="Filter versions (e.g. 1.20)..."
                    value={versionSearch}
                    onChange={(e) => setVersionSearch(e.target.value)}
                  />
                  <select className="input" value={version} onChange={(e) => setVersion(e.target.value)}>
                    {filteredVersions.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-claude-muted mb-1.5">Min RAM (MB)</label>
              <input
                type="number"
                step={256}
                className="input"
                value={minRamMb}
                onChange={(e) => setMinRamMb(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-claude-muted mb-1.5">Max RAM (MB)</label>
              <input
                type="number"
                step={256}
                className="input"
                value={maxRamMb}
                onChange={(e) => setMaxRamMb(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-claude-muted mb-1.5">MOTD</label>
              <input className="input" value={motd} onChange={(e) => setMotd(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-claude-muted mb-1.5">Java Runtime</label>
              <select
                className="input"
                value={javaVersion}
                onChange={(e) => setJavaVersion(e.target.value)}
              >
                <option value="auto">Auto (Recommended)</option>
                {javaRuntimes.map((rt) => (
                  <option key={rt.id} value={rt.id}>
                    {rt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-claude-muted mb-1.5">
              Backup Folder (Optional — defaults to Global Backup Folder)
            </label>
            <div className="flex gap-2">
              <input
                className="input font-mono text-xs"
                value={backupDir}
                onChange={(e) => setBackupDir(e.target.value)}
                placeholder="Global default backup folder"
              />
              <button
                type="button"
                onClick={() => setShowFolderPicker(true)}
                className="btn-secondary shrink-0"
              >
                <FolderOpen className="w-4 h-4 text-claude-accent" />
                Choose
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-1 text-sm text-claude-muted">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={aikarFlags}
                onChange={(e) => setAikarFlags(e.target.checked)}
                className="accent-claude-accent"
              />
              Aikar&apos;s GC Flags
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoStart}
                onChange={(e) => setAutoStart(e.target.checked)}
                className="accent-claude-accent"
              />
              Auto-start on boot
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoRestart}
                onChange={(e) => setAutoRestart(e.target.checked)}
                className="accent-claude-accent"
              />
              Auto-restart on crash
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptEula}
                onChange={(e) => setAcceptEula(e.target.checked)}
                className="accent-claude-accent"
              />
              Accept Minecraft EULA
            </label>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-500 text-xs">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Creating...' : 'Create Server'}
            </button>
          </div>
        </form>
      </div>

      {showFolderPicker && (
        <FolderPickerModal
          initialPath={backupDir}
          onSelect={(dir) => {
            setBackupDir(dir);
            setShowFolderPicker(false);
          }}
          onClose={() => setShowFolderPicker(false)}
        />
      )}
    </div>
  );
}
