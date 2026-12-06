import React, { useEffect, useState } from 'react';
import { FolderOpen, Save, Lock, CheckCircle2 } from 'lucide-react';
import { api } from '../api.js';
import FolderPickerModal from './FolderPickerModal.jsx';

export default function GlobalSettings({ onSettingsChanged }) {
  const [panelName, setPanelName] = useState('CraftDeck');
  const [defaultBackupDir, setDefaultBackupDir] = useState('');
  const [defaultBackupRetention, setDefaultBackupRetention] = useState(5);
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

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
        <h1 className="text-2xl font-bold tracking-tight">Global Settings</h1>
        <p className="text-sm text-slate-400">
          Configure default backup folder, retention policy, and admin security
        </p>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {notice}
        </div>
      )}

      <form onSubmit={handleSaveSettings} className="card p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Panel &amp; Backup Defaults</h2>
          <button type="submit" disabled={saving} className="btn-primary">
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Panel Name</label>
          <input className="input" value={panelName} onChange={(e) => setPanelName(e.target.value)} />
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Default Backup Folder</label>
          <div className="flex gap-2">
            <input
              className="input font-mono text-xs"
              value={defaultBackupDir}
              onChange={(e) => setDefaultBackupDir(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPicker(true)}
              className="btn-secondary shrink-0"
            >
              <FolderOpen className="w-4 h-4 text-amber-400" />
              Browse
            </button>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Individual servers can also override this folder on their Backups tab.
          </p>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Default Retention (Keep Last N Backups)</label>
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

      <form onSubmit={handlePasswordChange} className="card p-6 space-y-4">
        <h2 className="font-semibold flex items-center gap-2">
          <Lock className="w-4 h-4 text-emerald-400" />
          Change Admin Password
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Current Password</label>
            <input
              type="password"
              className="input"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">New Password</label>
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
        {pwMsg && <div className="text-xs text-emerald-400">{pwMsg}</div>}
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
