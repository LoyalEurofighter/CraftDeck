import React, { useEffect, useState } from 'react';
import {
  FolderOpen,
  Save,
  Lock,
  CheckCircle2,
  RefreshCw,
  ArrowUpCircle,
  GitBranch,
} from 'lucide-react';
import { api } from '../api.js';
import FolderPickerModal from './FolderPickerModal.jsx';

export default function GlobalSettings({ onSettingsChanged, updateStatus, onRefreshUpdate }) {
  const [panelName, setPanelName] = useState('CraftDeck');
  const [defaultBackupDir, setDefaultBackupDir] = useState('');
  const [defaultBackupRetention, setDefaultBackupRetention] = useState(5);
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [triggeringUpdate, setTriggeringUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState('');

  useEffect(() => {
    api('/api/settings')
      .then((s) => {
        setPanelName(s.panelName || 'CraftDeck');
        setDefaultBackupDir(s.defaultBackupDir || '');
        setDefaultBackupRetention(s.defaultBackupRetention || 5);
      })
      .catch(() => {});
  }, []);

  async function handleSaveSettings(e) {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    try {
      const updated = await api('/api/settings', {
        method: 'PUT',
        body: {
          panelName,
          defaultBackupDir,
          defaultBackupRetention: Number(defaultBackupRetention),
        },
      });
      setNotice('Global settings saved!');
      onSettingsChanged(updated);
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleCheckUpdate() {
    setCheckingUpdate(true);
    setUpdateMsg('');
    try {
      await onRefreshUpdate();
    } finally {
      setCheckingUpdate(false);
    }
  }

  async function handleTriggerUpdate() {
    setTriggeringUpdate(true);
    setUpdateMsg('');
    try {
      const res = await api('/api/system/update-trigger', { method: 'POST' });
      setUpdateMsg(res.message);
      onRefreshUpdate();
    } catch (err) {
      alert(err.message);
    } finally {
      setTriggeringUpdate(false);
    }
  }

  async function handlePasswordChange(e) {
    e.preventDefault();
    setPwMsg('');
    try {
      await api('/api/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg('Password updated successfully!');
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-4xl font-medium heading-serif text-claude-text">
          Settings &amp; Updates
        </h1>
        <p className="text-sm text-claude-muted mt-1">
          Configure automatic GitHub updates, default backup folder, and admin security
        </p>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {notice}
        </div>
      )}

      {/* Auto-Updater Card */}
      <div className="card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium heading-serif flex items-center gap-2 text-claude-text">
              <GitBranch className="w-4 h-4 text-claude-accent" />
              GitHub Auto-Updater
            </h2>
            <p className="text-xs text-claude-muted mt-0.5">
              Automatically pulls new commits from GitHub and rebuilds Docker — no manual <code>./deploy.sh</code> needed.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handleCheckUpdate} disabled={checkingUpdate} className="btn-secondary text-xs">
              <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
              Check Now
            </button>
            <button onClick={handleTriggerUpdate} disabled={triggeringUpdate} className="btn-primary text-xs">
              <ArrowUpCircle className="w-3.5 h-3.5" />
              {triggeringUpdate ? 'Triggering...' : 'Update Now'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-claude-elevated border border-claude-border">
            <div className="text-claude-faint mb-1">Repository</div>
            <div className="font-mono text-claude-text truncate">
              {updateStatus?.repo || 'loyaleurofighter/craftdeck'}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-claude-elevated border border-claude-border">
            <div className="text-claude-faint mb-1">Running Commit</div>
            <div className="font-mono text-claude-text">
              {updateStatus?.currentCommit || 'unknown'}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-claude-elevated border border-claude-border">
            <div className="text-claude-faint mb-1">Latest on GitHub</div>
            <div className="font-mono text-claude-accent">
              {updateStatus?.latestCommit || '—'}
              {updateStatus?.updateAvailable ? ' (New!)' : ''}
            </div>
          </div>
        </div>

        {updateStatus?.latestMessage && (
          <div className="text-xs text-claude-muted">
            Latest commit: <span className="text-claude-text">{updateStatus.latestMessage}</span>
          </div>
        )}

        {updateStatus?.hostStatus?.lastCheckedAt && (
          <div className="text-xs text-claude-faint">
            Host auto-updater last checked:{' '}
            {new Date(updateStatus.hostStatus.lastCheckedAt).toLocaleString()} ({updateStatus.hostStatus.state} — {updateStatus.hostStatus.message})
          </div>
        )}

        {updateStatus?.recentLog && (
          <pre className="p-3 rounded-xl bg-[#11100f] border border-claude-border text-[11px] font-mono text-claude-muted overflow-x-auto max-h-36">
            {updateStatus.recentLog}
          </pre>
        )}

        {updateMsg && (
          <div className="p-3 rounded-xl bg-claude-accent/10 border border-claude-accent/25 text-claude-accent text-xs">
            {updateMsg}
          </div>
        )}
      </div>

      {/* Panel & Backup Defaults */}
      <form onSubmit={handleSaveSettings} className="card p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium heading-serif text-claude-text">
            Panel &amp; Backup Defaults
          </h2>
          <button type="submit" disabled={saving} className="btn-primary">
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>

        <div>
          <label className="block text-xs text-claude-muted mb-1.5">Panel Name</label>
          <input className="input" value={panelName} onChange={(e) => setPanelName(e.target.value)} />
        </div>

        <div>
          <label className="block text-xs text-claude-muted mb-1.5">Default Backup Folder</label>
          <div className="flex gap-2">
            <input
              className="input font-mono text-xs"
              value={defaultBackupDir}
              onChange={(e) => setDefaultBackupDir(e.target.value)}
            />
            <button type="button" onClick={() => setShowPicker(true)} className="btn-secondary shrink-0">
              <FolderOpen className="w-4 h-4 text-claude-accent" />
              Browse
            </button>
          </div>
          <p className="text-[11px] text-claude-faint mt-1">
            Individual servers can also override this folder on their Backups tab.
          </p>
        </div>

        <div>
          <label className="block text-xs text-claude-muted mb-1.5">
            Default Retention (Keep Last N Backups)
          </label>
          <input
            type="number"
            min={1}
            max={100}
            className="input max-w-xs"
            value={defaultBackupRetention}
            onChange={(e) => setDefaultBackupRetention(e.target.value)}
          />
        </div>
      </form>

      {/* Password Change */}
      <form onSubmit={handlePasswordChange} className="card p-6 space-y-4">
        <h2 className="text-lg font-medium heading-serif flex items-center gap-2 text-claude-text">
          <Lock className="w-4 h-4 text-claude-accent" />
          Change Admin Password
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-claude-muted mb-1.5">Current Password</label>
            <input
              type="password"
              className="input"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-xs text-claude-muted mb-1.5">New Password</label>
            <input
              type="password"
              className="input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={6}
              required
            />
          </div>
        </div>
        {pwMsg && <div className="text-xs text-emerald-600 dark:text-emerald-400">{pwMsg}</div>}
        <button type="submit" className="btn-secondary">
          Update Password
        </button>
      </form>

      {showPicker && (
        <FolderPickerModal
          initialPath={defaultBackupDir}
          onSelect={(dir) => {
            setDefaultBackupDir(dir);
            setShowPicker(false);
          }}
          onClose={() => setShowPicker(false)}
        />
      )}
    </div>
  );
}
