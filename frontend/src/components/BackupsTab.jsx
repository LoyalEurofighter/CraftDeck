import React, { useEffect, useState } from 'react';
import {
  Archive,
  FolderOpen,
  Download,
  RotateCcw,
  Trash2,
  Clock,
  CheckCircle2,
  Plus,
} from 'lucide-react';
import { api, formatBytes, getToken } from '../api.js';
import FolderPickerModal from './FolderPickerModal.jsx';

const CRON_PRESETS = [
  { label: 'Every 6 hours', cron: '0 */6 * * *' },
  { label: 'Every 12 hours', cron: '0 */12 * * *' },
  { label: 'Daily at 4:00 AM', cron: '0 4 * * *' },
  { label: 'Weekly (Sunday 4:00 AM)', cron: '0 4 * * 0' },
];

export default function BackupsTab({ server, onServerUpdated }) {
  const [backupInfo, setBackupInfo] = useState({ backupDir: '', customBackupDir: '', backups: [] });
  const [label, setLabel] = useState('');
  const [creating, setCreating] = useState(false);
  const [restoringId, setRestoringId] = useState(null);
  const [showPicker, setShowPicker] = useState(false);
  const [scheduleEnabled, setScheduleEnabled] = useState(Boolean(server.backupScheduleEnabled));
  const [backupCron, setBackupCron] = useState(server.backupCron || '0 4 * * *');
  const [retention, setRetention] = useState(server.backupRetention || 5);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function loadBackups() {
    try {
      const data = await api(`/api/servers/${server.id}/backups`);
      setBackupInfo(data);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadBackups();
    setScheduleEnabled(Boolean(server.backupScheduleEnabled));
    setBackupCron(server.backupCron || '0 4 * * *');
    setRetention(server.backupRetention || 5);
  }, [server.id]);

  async function handleChooseFolder(dir) {
    setShowPicker(false);
    setError('');
    try {
      await api(`/api/servers/${server.id}`, {
        method: 'PUT',
        body: { backupDir: dir },
      });
      setNotice(`Backup folder updated to ${dir}`);
      await loadBackups();
      onServerUpdated();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateBackup(e) {
    e.preventDefault();
    setCreating(true);
    setError('');
    setNotice('');
    try {
      await api(`/api/servers/${server.id}/backups`, {
        method: 'POST',
        body: { label: label.trim() || 'Manual Backup' },
      });
      setLabel('');
      setNotice('Backup created successfully!');
      await loadBackups();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveSchedule(e) {
    e.preventDefault();
    setSavingSchedule(true);
    setError('');
    setNotice('');
    try {
      await api(`/api/servers/${server.id}`, {
        method: 'PUT',
        body: {
          backupScheduleEnabled: scheduleEnabled,
          backupCron,
          backupRetention: Number(retention),
        },
      });
      setNotice('Backup schedule saved!');
      onServerUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingSchedule(false);
    }
  }

  async function handleRestore(b) {
    if (!confirm(`Restore "${b.filename}"? Make sure the server is stopped first. Current files will be overwritten.`)) {
      return;
    }
    setRestoringId(b.id);
    setError('');
    setNotice('');
    try {
      await api(`/api/servers/${server.id}/backups/${b.id}/restore`, { method: 'POST' });
      setNotice(`Restored backup ${b.filename}!`);
    } catch (err) {
      setError(err.message);
    } finally {
      setRestoringId(null);
    }
  }

  async function handleDelete(b) {
    if (!confirm(`Delete backup "${b.filename}"?`)) return;
    try {
      await api(`/api/backups/${b.id}`, { method: 'DELETE' });
      await loadBackups();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-5">
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
          {error}
        </div>
      )}

      {/* Choosable Backup Folder Card */}
      <div className="card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
            Backup Storage Folder
          </div>
          <div className="font-mono text-sm text-emerald-300 break-all">
            {backupInfo.backupDir || server.effectiveBackupDir}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {backupInfo.customBackupDir
              ? 'Custom folder set for this server'
              : 'Using Global Default backup folder'}
          </div>
        </div>
        <button onClick={() => setShowPicker(true)} className="btn-secondary shrink-0">
          <FolderOpen className="w-4 h-4 text-amber-400" />
          Choose Folder
        </button>
      </div>

      {/* Create Backup & Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form onSubmit={handleCreateBackup} className="card p-5 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Archive className="w-4 h-4 text-emerald-400" />
            Instant Backup
          </div>
          <p className="text-xs text-slate-400">
            Safely flushes world saves if the server is online and creates a compressed <code>.tar.gz</code> archive.
          </p>
          <div className="flex gap-2">
            <input
              className="input"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Optional label (e.g. Before Nether Update)"
            />
            <button type="submit" disabled={creating} className="btn-primary shrink-0">
              <Plus className="w-4 h-4" />
              {creating ? 'Backing up...' : 'Backup Now'}
            </button>
          </div>
        </form>

        <form onSubmit={handleSaveSchedule} className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Clock className="w-4 h-4 text-sky-400" />
              Scheduled Backups
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={scheduleEnabled}
                onChange={(e) => setScheduleEnabled(e.target.checked)}
                className="accent-emerald-500"
              />
              Enabled
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Preset / Cron</label>
              <select
                className="input text-xs"
                value={CRON_PRESETS.some((p) => p.cron === backupCron) ? backupCron : 'custom'}
                onChange={(e) => {
                  if (e.target.value !== 'custom') setBackupCron(e.target.value);
                }}
              >
                {CRON_PRESETS.map((p) => (
                  <option key={p.cron} value={p.cron}>
                    {p.label}
                  </option>
                ))}
                <option value="custom">Custom Cron</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Keep Last N Backups</label>
              <input
                type="number"
                min={1}
                max={100}
                className="input text-xs"
                value={retention}
                onChange={(e) => setRetention(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <input
              className="input font-mono text-xs"
              value={backupCron}
              onChange={(e) => setBackupCron(e.target.value)}
              placeholder="0 4 * * *"
            />
            <button type="submit" disabled={savingSchedule} className="btn-secondary shrink-0 text-xs">
              {savingSchedule ? 'Saving...' : 'Save Schedule'}
            </button>
          </div>
        </form>
      </div>

      {/* Backup History */}
      <div className="card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 font-semibold text-sm">
          Saved Backups ({backupInfo.backups.length})
        </div>
        {backupInfo.backups.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No backups created yet. Click &ldquo;Backup Now&rdquo; to create your first snapshot.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {backupInfo.backups.map((b) => (
              <div key={b.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium text-sm truncate">{b.label || b.filename}</div>
                  <div className="text-xs text-slate-400 font-mono truncate">{b.filename}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {new Date(b.createdAt).toLocaleString()} · {formatBytes(b.size)} · {b.folder}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`/api/backups/${b.id}/download?token=${encodeURIComponent(getToken())}`}
                    className="btn-secondary text-xs py-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </a>
                  <button
                    onClick={() => handleRestore(b)}
                    disabled={restoringId === b.id}
                    className="btn-secondary text-xs py-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {restoringId === b.id ? 'Restoring...' : 'Restore'}
                  </button>
                  <button
                    onClick={() => handleDelete(b)}
                    className="btn-danger text-xs py-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showPicker && (
        <FolderPickerModal
          initialPath={backupInfo.backupDir}
          onSelect={handleChooseFolder}
          onClose={() => setShowPicker(false)}
        />
      )}
    </div>
  );
}
