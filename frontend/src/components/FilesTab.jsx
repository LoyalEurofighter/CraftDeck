import React, { useEffect, useState } from 'react';
import {
  Folder,
  FileText,
  ArrowUp,
  Upload,
  FolderPlus,
  Trash2,
  Save,
  X,
} from 'lucide-react';
import { api, formatBytes } from '../api.js';

export default function FilesTab({ server }) {
  const [currentPath, setCurrentPath] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [editingFile, setEditingFile] = useState(null); // { path, content }
  const [savingFile, setSavingFile] = useState(false);

  async function loadDir(relPath = currentPath) {
    setLoading(true);
    setError('');
    try {
      const data = await api(
        `/api/servers/${server.id}/files?path=${encodeURIComponent(relPath)}`
      );
      setCurrentPath(data.path || '');
      setItems(data.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDir('');
  }, [server.id]);

  function goUp() {
    if (!currentPath) return;
    const parts = currentPath.split('/').filter(Boolean);
    parts.pop();
    loadDir(parts.join('/'));
  }

  async function openFile(item) {
    if (item.isDirectory) {
      loadDir(item.path);
      return;
    }
    try {
      const data = await api(
        `/api/servers/${server.id}/files/content?path=${encodeURIComponent(item.path)}`
      );
      setEditingFile({ path: item.path, content: data.content });
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveFile() {
    if (!editingFile) return;
    setSavingFile(true);
    try {
      await api(`/api/servers/${server.id}/files/content`, {
        method: 'PUT',
        body: { path: editingFile.path, content: editingFile.content },
      });
      setEditingFile(null);
      loadDir(currentPath);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingFile(false);
    }
  }

  async function handleNewFolder() {
    const name = prompt('New folder name:');
    if (!name) return;
    const rel = currentPath ? `${currentPath}/${name}` : name;
    try {
      await api(`/api/servers/${server.id}/files/mkdir`, {
        method: 'POST',
        body: { path: rel },
      });
      loadDir(currentPath);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    form.append('dir', currentPath);
    try {
      await api(`/api/servers/${server.id}/files/upload`, {
        method: 'POST',
        body: form,
      });
      loadDir(currentPath);
    } catch (err) {
      setError(err.message);
    } finally {
      e.target.value = '';
    }
  }

  async function handleDelete(item) {
    if (!confirm(`Delete "${item.name}"?`)) return;
    try {
      await api(
        `/api/servers/${server.id}/files?path=${encodeURIComponent(item.path)}`,
        { method: 'DELETE' }
      );
      loadDir(currentPath);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-4">
      <div className="card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <button onClick={goUp} disabled={!currentPath} className="btn-secondary text-xs py-1.5">
            <ArrowUp className="w-3.5 h-3.5" />
            Up
          </button>
          <span className="font-mono text-xs text-emerald-300 truncate">
            /{currentPath}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={handleNewFolder} className="btn-secondary text-xs py-1.5">
            <FolderPlus className="w-3.5 h-3.5" />
            New Folder
          </button>
          <label className="btn-primary text-xs py-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Upload File
            <input type="file" className="hidden" onChange={handleUpload} />
          </label>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
          {error}
        </div>
      )}

      <div className="card overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading files...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">Empty directory</div>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {items.map((item) => (
              <div
                key={item.path}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-surface-850 transition"
              >
                <button
                  onClick={() => openFile(item)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left"
                >
                  {item.isDirectory ? (
                    <Folder className="w-4 h-4 text-amber-400 shrink-0" />
                  ) : (
                    <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span className="text-sm truncate">{item.name}</span>
                </button>
                <div className="flex items-center gap-4 shrink-0 text-xs text-slate-500">
                  <span>{item.isDirectory ? 'Folder' : formatBytes(item.size)}</span>
                  <button
                    onClick={() => handleDelete(item)}
                    className="p-1.5 rounded-lg hover:bg-rose-500/15 text-slate-500 hover:text-rose-300 transition"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {editingFile && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl card p-5 flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between mb-3">
              <div className="font-mono text-sm text-emerald-300 truncate">{editingFile.path}</div>
              <button onClick={() => setEditingFile(null)} className="p-1.5 rounded-lg hover:bg-surface-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            <textarea
              className="flex-1 min-h-[420px] w-full bg-[#070b12] border border-slate-800 rounded-xl p-4 font-mono text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
              value={editingFile.content}
              onChange={(e) => setEditingFile({ ...editingFile, content: e.target.value })}
            />
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setEditingFile(null)} className="btn-secondary">
                Cancel
              </button>
              <button onClick={saveFile} disabled={savingFile} className="btn-primary">
                <Save className="w-4 h-4" />
                {savingFile ? 'Saving...' : 'Save File'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
