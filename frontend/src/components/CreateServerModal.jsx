import React, { useEffect, useState } from 'react';
import { X, Sparkles, FolderOpen } from 'lucide-react';
import { api } from '../api.js';
import FolderPickerModal from './FolderPickerModal.jsx';

const SERVER_TYPES = [
  { id: 'paper', label: 'Paper', desc: 'Fastest & best for plugins (Recommended)' },
  { id: 'purpur', label: 'Purpur', desc: 'Paper fork with extra gameplay features' },
  { id: 'vanilla', label: 'Vanilla', desc: 'Official Mojang server' },
  { id: 'fabric', label: 'Fabric', desc: 'Lightweight modded server' },
  { id: 'custom', label: 'Custom JAR', desc: 'Upload your own server.jar later' },
];

export default function CreateServerModal({ onClose, onCreated }) {
  const [name, setName] = useState('Survival SMP');
  const [type, setType] = useState('paper');
  const [versions, setVersions] = useState(['1.21.4']);
  const [version, setVersion] = useState('1.21.4');
  const [port, setPort] = useState(25565);
  const [minRamMb, setMinRamMb] = useState(1024);
  const [maxRamMb, setMaxRamMb] = useState(2048);
  const [aikarFlags, setAikarFlags] = useState(true);
  const [autoStart, setAutoStart] = useState(false);
  const [acceptEula, setAcceptEula] = useState(true);
  const [motd, setMotd] = useState('Welcome to our CraftDeck Server!');
  const [backupDir, setBackupDir] = useState('');
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (type === 'custom') return;
    setLoadingVersions(true);
    api(`/api/versions/${type}`)
      .then((d) => {
        if (d.versions?.length) {
          setVersions(d.versions);
          setVersion(d.versions[0]);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingVersions(false));
  }, [type]);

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
          aikarFlags,
          autoStart,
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
    <div className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl card p-6 shadow-2xl my-8">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Create Minecraft Server</h2>
              <p className="text-xs text-slate-400">Automatically downloads the server JAR into your home folder</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-surface-800 text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Server Name</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Port</label>
              <input
                type="number"
                className="input"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                min={1024}
                max={65535}
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-2">Server Software</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {SERVER_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setType(t.id)}
                  className={`p-3 rounded-xl border text-left transition ${
                    type === t.id
                      ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200'
                      : 'bg-surface-950 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="font-semibold text-sm">{t.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">{t.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Minecraft Version {loadingVersions && '(loading...)'}
              </label>
              {type === 'custom' ? (
                <input className="input" value={version} onChange={(e) => setVersion(e.target.value)} />
              ) : (
                <select className="input" value={version} onChange={(e) => setVersion(e.target.value)}>
                  {versions.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Min RAM (MB)</label>
              <input
                type="number"
                step={256}
                className="input"
                value={minRamMb}
                onChange={(e) => setMinRamMb(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Max RAM (MB)</label>
              <input
                type="number"
                step={256}
                className="input"
                value={maxRamMb}
                onChange={(e) => setMaxRamMb(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">MOTD (Server List Description)</label>
            <input className="input" value={motd} onChange={(e) => setMotd(e.target.value)} />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Backup Folder (Optional — leave blank to use Global Default)
            </label>
            <div className="flex gap-2">
              <input
                className="input font-mono text-xs"
                value={backupDir}
                onChange={(e) => setBackupDir(e.target.value)}
                placeholder="Default backup folder"
              />
              <button
                type="button"
                onClick={() => setShowFolderPicker(true)}
                className="btn-secondary shrink-0"
              >
                <FolderOpen className="w-4 h-4" />
                Choose
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-1 text-sm text-slate-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={aikarFlags}
                onChange={(e) => setAikarFlags(e.target.checked)}
                className="rounded accent-emerald-500"
              />
              Use Aikar&apos;s GC Flags
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoStart}
                onChange={(e) => setAutoStart(e.target.checked)}
                className="rounded accent-emerald-500"
              />
              Auto-start on boot
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptEula}
                onChange={(e) => setAcceptEula(e.target.checked)}
                className="rounded accent-emerald-500"
              />
              Accept Minecraft EULA
            </label>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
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
