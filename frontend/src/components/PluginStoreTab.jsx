import React, { useEffect, useState } from 'react';
import {
  Search,
  Download,
  ExternalLink,
  Package,
  Power,
  Trash2,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { api, formatBytes, formatNumber } from '../api.js';

const CATEGORIES = [
  { id: '', label: 'All' },
  { id: 'management', label: 'Management' },
  { id: 'optimization', label: 'Optimization' },
  { id: 'economy', label: 'Economy' },
  { id: 'worldgen', label: 'World Gen' },
  { id: 'utility', label: 'Utility' },
  { id: 'social', label: 'Social' },
];

export default function PluginStoreTab({ server }) {
  const [view, setView] = useState('store'); // store | installed
  const [source, setSource] = useState('modrinth');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [filterByVersion, setFilterByVersion] = useState(true);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [installingId, setInstallingId] = useState(null);
  const [installedIds, setInstalledIds] = useState(new Set());
  const [installedList, setInstalledList] = useState({ folder: 'plugins', items: [] });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const isFabric = server.type === 'fabric';
  const isVanilla = server.type === 'vanilla';

  async function searchPlugins(e) {
    if (e) e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        source: isFabric ? 'modrinth' : source,
        q: query,
        version: filterByVersion ? server.version : '',
        category,
        limit: '24',
      });
      const data = await api(`/api/servers/${server.id}/plugins/search?${params.toString()}`);
      setResults(data.hits || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadInstalled() {
    try {
      const data = await api(`/api/servers/${server.id}/plugins/installed`);
      setInstalledList(data);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    searchPlugins();
    loadInstalled();
  }, [server.id, source, category, filterByVersion]);

  async function handleInstall(item) {
    setInstallingId(item.id);
    setMessage('');
    setError('');
    try {
      const res = await api(`/api/servers/${server.id}/plugins/install`, {
        method: 'POST',
        body: {
          source: item.source,
          projectId: item.id,
          mcVersion: server.version,
        },
      });
      setInstalledIds((prev) => new Set(prev).add(item.id));
      setMessage(`Installed ${res.installed.name} into /${res.installed.folder}. Restart server to activate.`);
      loadInstalled();
    } catch (err) {
      setError(err.message);
    } finally {
      setInstallingId(null);
    }
  }

  async function handleToggle(filename) {
    try {
      await api(`/api/servers/${server.id}/plugins/toggle`, {
        method: 'POST',
        body: { filename },
      });
      loadInstalled();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(filename) {
    if (!confirm(`Delete ${filename}?`)) return;
    try {
      await api(`/api/servers/${server.id}/plugins/${encodeURIComponent(filename)}`, {
        method: 'DELETE',
      });
      loadInstalled();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-4">
      {isVanilla && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
          This server is running <b>Vanilla</b>, which does not load Bukkit/Paper plugins. Switch to <b>Paper</b> or <b>Purpur</b> in Settings to use plugins!
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-surface-900 border border-slate-800 rounded-xl p-1">
          <button
            onClick={() => setView('store')}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition ${
              view === 'store' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            {isFabric ? 'Mod Store' : 'Plugin Store'}
          </button>
          <button
            onClick={() => {
              setView('installed');
              loadInstalled();
            }}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition ${
              view === 'installed' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Installed ({installedList.items.length})
          </button>
        </div>

        {view === 'store' && !isFabric && (
          <div className="inline-flex bg-surface-900 border border-slate-800 rounded-xl p-1 text-xs">
            <button
              onClick={() => setSource('modrinth')}
              className={`px-3 py-1 rounded-lg font-medium transition ${
                source === 'modrinth' ? 'bg-surface-700 text-emerald-300' : 'text-slate-400'
              }`}
            >
              Modrinth
            </button>
            <button
              onClick={() => setSource('hangar')}
              className={`px-3 py-1 rounded-lg font-medium transition ${
                source === 'hangar' ? 'bg-surface-700 text-emerald-300' : 'text-slate-400'
              }`}
            >
              Hangar (PaperMC)
            </button>
          </div>
        )}
      </div>

      {message && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {message}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
          {error}
        </div>
      )}

      {view === 'store' ? (
        <>
          <form onSubmit={searchPlugins} className="card p-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-2.5" />
                <input
                  className="input pl-10"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Search ${isFabric ? 'Fabric mods' : 'plugins (EssentialsX, WorldEdit, LuckPerms, Geyser...)'}`}
                />
              </div>
              <button type="submit" disabled={loading} className="btn-primary">
                {loading ? 'Searching...' : 'Search'}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {source === 'modrinth' && (
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategory(c.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs transition ${
                        category === c.id
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-surface-950 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              )}

              <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filterByVersion}
                  onChange={(e) => setFilterByVersion(e.target.checked)}
                  className="accent-emerald-500"
                />
                Filter for MC {server.version}
              </label>
            </div>
          </form>

          {loading ? (
            <div className="card p-12 text-center text-sm text-slate-400">
              Searching {source === 'hangar' ? 'Hangar' : 'Modrinth'}...
            </div>
          ) : results.length === 0 ? (
            <div className="card p-12 text-center text-sm text-slate-400">
              No plugins found. Try a different search or uncheck &ldquo;Filter for MC {server.version}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {results.map((item) => {
                const isInstalling = installingId === item.id;
                const justInstalled = installedIds.has(item.id);
                return (
                  <div key={item.id} className="card p-4 flex gap-3.5 items-start">
                    {item.iconUrl ? (
                      <img
                        src={item.iconUrl}
                        alt=""
                        className="w-12 h-12 rounded-xl object-cover bg-surface-950 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-surface-800 flex items-center justify-center text-slate-500 shrink-0">
                        <Package className="w-6 h-6" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-sm hover:text-emerald-300 inline-flex items-center gap-1 truncate max-w-full"
                          >
                            <span className="truncate">{item.name}</span>
                            <ExternalLink className="w-3 h-3 shrink-0 opacity-60" />
                          </a>
                          <div className="text-[11px] text-slate-500">
                            by {item.author} · {formatNumber(item.downloads)} downloads
                          </div>
                        </div>
                        <button
                          onClick={() => handleInstall(item)}
                          disabled={isInstalling}
                          className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition ${
                            justInstalled
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                          }`}
                        >
                          <Download className="w-3.5 h-3.5" />
                          {isInstalling ? 'Installing...' : justInstalled ? 'Installed' : 'Install'}
                        </button>
                      </div>
                      <p className="text-xs text-slate-400 mt-1.5 line-clamp-2">{item.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
            <div className="text-sm font-medium">
              Installed in <code className="text-emerald-300">/{installedList.folder}</code>
            </div>
            <button onClick={loadInstalled} className="btn-secondary text-xs py-1.5">
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>
          {installedList.items.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No {installedList.folder} installed yet. Browse the store to install with 1 click!
            </div>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {installedList.items.map((p) => (
                <div key={p.name} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`font-medium text-sm truncate ${p.enabled ? 'text-slate-100' : 'text-slate-500 line-through'}`}>
                        {p.name}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase ${
                          p.enabled
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {p.enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{formatBytes(p.size)}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleToggle(p.name)}
                      className="btn-secondary text-xs py-1.5"
                    >
                      <Power className="w-3.5 h-3.5" />
                      {p.enabled ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      onClick={() => handleDelete(p.name)}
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
      )}
    </div>
  );
}
