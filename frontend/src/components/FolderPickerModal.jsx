import React, { useEffect, useState } from 'react';
import { Folder, FolderPlus, ArrowUp, Check, X, Home } from 'lucide-react';
import { api } from '../api.js';

export default function FolderPickerModal({ initialPath, onSelect, onClose }) {
  const [data, setData] = useState({ root: '', current: '', parent: null, folders: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [creating, setCreating] = useState(false);

  async function loadFolder(path = '') {
    setLoading(true);
    setError('');
    try {
      const q = path ? `?path=${encodeURIComponent(path)}` : '';
      const res = await api(`/api/backups/folders${q}`);
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFolder(initialPath || '');
  }, [initialPath]);

  async function handleCreateFolder(e) {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setCreating(true);
    setError('');
    try {
      const created = await api('/api/backups/folders', {
        method: 'POST',
        body: { parentPath: data.current, name: newFolderName.trim() },
      });
      setNewFolderName('');
      await loadFolder(created.path);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg card p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold">Choose Backup Folder</h3>
            <p className="text-xs text-slate-400">Browse your home folder or create a new directory</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-surface-800 text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-2 mb-3 bg-surface-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-emerald-300">
          <Home className="w-4 h-4 shrink-0 text-slate-400" />
          <span className="truncate">{data.current || '...'}</span>
        </div>

        <div className="flex items-center gap-2 mb-3">
          <button
            type="button"
            disabled={!data.parent || loading}
            onClick={() => data.parent && loadFolder(data.parent)}
            className="btn-secondary text-xs py-1.5"
          >
            <ArrowUp className="w-3.5 h-3.5" />
            Up
          </button>
          <form onSubmit={handleCreateFolder} className="flex-1 flex gap-2">
            <input
              className="input py-1.5 text-xs"
              placeholder="New folder name..."
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
            />
            <button type="submit" disabled={creating || !newFolderName.trim()} className="btn-secondary text-xs py-1.5">
              <FolderPlus className="w-3.5 h-3.5" />
              Create
            </button>
          </form>
        </div>

        {error && (
          <div className="mb-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
            {error}
          </div>
        )}

        <div className="h-64 overflow-y-auto border border-slate-800 rounded-xl bg-surface-950 divide-y divide-slate-800/60">
          {loading ? (
            <div className="p-6 text-center text-xs text-slate-500">Loading folders...</div>
          ) : data.folders.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">No subfolders here. You can select this folder or create a new one above.</div>
          ) : (
            data.folders.map((f) => (
              <button
                key={f.path}
                type="button"
                onClick={() => loadFolder(f.path)}
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-surface-850 text-left text-sm transition"
              >
                <Folder className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="truncate">{f.name}</span>
              </button>
            ))
          )}
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            disabled={!data.current}
            onClick={() => onSelect(data.current)}
            className="btn-primary"
          >
            <Check className="w-4 h-4" />
            Use This Folder
          </button>
        </div>
      </div>
    </div>
  );
}
