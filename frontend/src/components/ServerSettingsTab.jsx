import React, { useEffect, useState } from 'react';
import { Save, Trash2, Download, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '../api.js';

export default function ServerSettingsTab({ server, onUpdated, onDeleted }) {
  const [name, setName] = useState(server.name);
  const [port, setPort] = useState(server.port);
  const [minRamMb, setMinRamMb] = useState(server.minRamMb);
  const [maxRamMb, setMaxRamMb] = useState(server.maxRamMb);
  const [jarFile, setJarFile] = useState(server.jarFile || 'server.jar');
  const [javaVersion, setJavaVersion] = useState(server.javaVersion || 'auto');
  const [javaRuntimes, setJavaRuntimes] = useState([]);
  const [aikarFlags, setAikarFlags] = useState(Boolean(server.aikarFlags));
  const [autoStart, setAutoStart] = useState(Boolean(server.autoStart));
  const [autoRestart, setAutoRestart] = useState(Boolean(server.autoRestart));
  const [maxRestartAttempts, setMaxRestartAttempts] = useState(server.maxRestartAttempts || 3);
  const [restartWindowMinutes, setRestartWindowMinutes] = useState(server.restartWindowMinutes || 5);
  const [extraJvmArgs, setExtraJvmArgs] = useState(server.extraJvmArgs || '');
  const [saving, setSaving] = useState(false);
  const [reinstalling, setReinstalling] = useState(false);
  const [newType, setNewType] = useState(server.type);
  const [newVersion, setNewVersion] = useState(server.version);
  const [notice, setNotice] = useState('');
  const [portWarning, setPortWarning] = useState('');

  useEffect(() => {
    api('/api/system/java-runtimes')
      .then((d) => setJavaRuntimes(d.runtimes || []))
      .catch(() => {});
  }, []);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    setPortWarning('');
    try {
      const res = await api(`/api/servers/${server.id}`, {
        method: 'PUT',
        body: {
          name,
          port: Number(port),
          minRamMb: Number(minRamMb),
          maxRamMb: Number(maxRamMb),
          jarFile,
          javaVersion,
          aikarFlags,
          autoStart,
          autoRestart,
          maxRestartAttempts: Number(maxRestartAttempts),
          restartWindowMinutes: Number(restartWindowMinutes),
          extraJvmArgs,
        },
      });
      setNotice('Server settings saved!');
      if (res.portWarning) setPortWarning(res.portWarning);
      onUpdated();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleReinstall(e) {
    e.preventDefault();
    setReinstalling(true);
    setNotice('');
    try {
      await api(`/api/servers/${server.id}/reinstall-jar`, {
        method: 'POST',
        body: { type: newType, version: newVersion },
      });
      setNotice(`Downloaded ${newType} ${newVersion} server JAR!`);
      onUpdated();
    } catch (err) {
      alert(err.message);
    } finally {
      setReinstalling(false);
    }
  }

  async function handleDelete(deleteFiles) {
    const msg = deleteFiles
      ? `PERMANENTLY delete "${server.name}" AND all world/plugin files in ${server.dir}?`
      : `Remove "${server.name}" from CraftDeck? (Files in ${server.dir} will be kept)`;
    if (!confirm(msg)) return;
    try {
      await api(`/api/servers/${server.id}?deleteFiles=${deleteFiles}`, {
        method: 'DELETE',
      });
      onDeleted();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div className="space-y-5">
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {notice}
        </div>
      )}

      {portWarning && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {portWarning}
        </div>
      )}

      <form onSubmit={handleSave} className="card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-medium heading-serif text-claude-text">Server Configuration</h3>
            <p className="text-xs text-claude-faint font-mono mt-0.5">{server.dir}</p>
          </div>
          <button type="submit" disabled={saving} className="btn-primary">
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-claude-muted mb-1.5">Display Name</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs text-claude-muted mb-1.5">Server Port</label>
            <input type="number" className="input" value={port} onChange={(e) => setPort(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs text-claude-muted mb-1.5">Min RAM (MB)</label>
            <input type="number" step={256} className="input" value={minRamMb} onChange={(e) => setMinRamMb(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs text-claude-muted mb-1.5">Max RAM (MB)</label>
            <input type="number" step={256} className="input" value={maxRamMb} onChange={(e) => setMaxRamMb(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs text-claude-muted mb-1.5">Server JAR Filename</label>
            <input className="input font-mono text-xs" value={jarFile} onChange={(e) => setJarFile(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs text-claude-muted mb-1.5">Java Runtime</label>
            <select
              className="input"
              value={javaVersion}
              onChange={(e) => setJavaVersion(e.target.value)}
            >
              <option value="auto">Auto (Recommended for MC version)</option>
              {javaRuntimes.map((rt) => (
                <option key={rt.id} value={rt.id}>
                  {rt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs text-claude-muted mb-1.5">Extra JVM Flags</label>
            <input
              className="input font-mono text-xs"
              value={extraJvmArgs}
              onChange={(e) => setExtraJvmArgs(e.target.value)}
              placeholder="-Dusing.aikars.flags=..."
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-2 text-sm text-claude-muted">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={aikarFlags}
              onChange={(e) => setAikarFlags(e.target.checked)}
              className="accent-claude-accent"
            />
            Use Aikar&apos;s GC Flags
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={autoStart}
              onChange={(e) => setAutoStart(e.target.checked)}
              className="accent-claude-accent"
            />
            Auto-start server when CraftDeck boots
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
        </div>

        {autoRestart && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-claude-border">
            <div>
              <label className="block text-xs text-claude-muted mb-1.5">
                Max Restart Attempts (before pausing)
              </label>
              <input
                type="number"
                min={1}
                max={10}
                className="input"
                value={maxRestartAttempts}
                onChange={(e) => setMaxRestartAttempts(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs text-claude-muted mb-1.5">
                Crash Window (minutes)
              </label>
              <input
                type="number"
                min={1}
                max={60}
                className="input"
                value={restartWindowMinutes}
                onChange={(e) => setRestartWindowMinutes(e.target.value)}
              />
            </div>
          </div>
        )}
      </form>

      <form onSubmit={handleReinstall} className="card p-6 space-y-4">
        <div>
          <h3 className="text-lg font-medium heading-serif text-claude-text">Switch / Update Server Software</h3>
          <p className="text-xs text-claude-muted">
            Download a fresh server JAR (switch between Paper, Purpur, Folia, Fabric, NeoForge, Forge, Quilt, Vanilla, or Velocity). World files are kept intact.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select className="input" value={newType} onChange={(e) => setNewType(e.target.value)}>
            <option value="paper">Paper</option>
            <option value="purpur">Purpur</option>
            <option value="folia">Folia</option>
            <option value="velocity">Velocity</option>
            <option value="vanilla">Vanilla</option>
            <option value="fabric">Fabric</option>
            <option value="neoforge">NeoForge</option>
            <option value="forge">Forge</option>
            <option value="quilt">Quilt</option>
          </select>
          <input
            className="input"
            value={newVersion}
            onChange={(e) => setNewVersion(e.target.value)}
            placeholder="e.g. 1.21.4"
          />
          <button type="submit" disabled={reinstalling} className="btn-secondary">
            <Download className="w-4 h-4" />
            {reinstalling ? 'Downloading...' : 'Download JAR'}
          </button>
        </div>
      </form>

      <div className="card p-6 border-rose-500/30 space-y-3">
        <h3 className="text-lg font-medium heading-serif text-rose-500">Danger Zone</h3>
        <div className="flex flex-wrap gap-3">
          <button onClick={() => handleDelete(false)} className="btn-secondary text-xs">
            Remove from Panel (Keep Files)
          </button>
          <button onClick={() => handleDelete(true)} className="btn-danger text-xs">
            <Trash2 className="w-3.5 h-3.5" />
            Delete Server &amp; All Files
          </button>
        </div>
      </div>
    </div>
  );
}
