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

const PLUGIN_CATEGORIES = [
  { id: '', label: 'All' },
  { id: 'management', label: 'Management' },
  { id: 'optimization', label: 'Optimization' },
  { id: 'economy', label: 'Economy' },
  { id: 'worldgen', label: 'World Gen' },
  { id: 'utility', label: 'Utility' },
  { id: 'social', label: 'Social' },
];

const MOD_CATEGORIES = [
  { id: '', label: 'All' },
  { id: 'optimization', label: 'Optimization' },
  { id: 'adventure', label: 'Adventure' },
  { id: 'magic', label: 'Magic' },
  { id: 'technology', label: 'Technology' },
  { id: 'worldgen', label: 'World Gen' },
  { id: 'storage', label: 'Storage' },
  { id: 'library', label: 'Libraries' },
];

const MOD_LOADERS = [
  { id: '', label: 'All Loaders' },
  { id: 'fabric', label: 'Fabric' },
  { id: 'neoforge', label: 'NeoForge' },
  { id: 'forge', label: 'Forge' },
  { id: 'quilt', label: 'Quilt' },
];

export default function PluginStoreTab({ server, mode = 'plugin' }) {
  const isMod = mode === 'mod';
  const [view, setView] = useState('store'); // store | installed
  const [source, setSource] = useState('modrinth');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [loader, setLoader] = useState(
    isMod && ['fabric', 'neoforge', 'forge', 'quilt'].includes(server.type)
      ? server.type
      : ''
  );
  const [filterByVersion, setFilterByVersion] = useState(true);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [installingId, setInstallingId] = useState(null);
  const [installedIds, setInstalledIds] = useState(new Set());
  const [installedList, setInstalledList] = useState({
    folder: isMod ? 'mods' : 'plugins',
    items: [],
  });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const categories = isMod ? MOD_CATEGORIES : PLUGIN_CATEGORIES;

  const isModServer = ['fabric', 'neoforge', 'forge', 'quilt'].includes(server.type);
  const isPluginServer = ['paper', 'purpur', 'folia', 'velocity'].includes(server.type);

  async function searchStore(e) {
    if (e) e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        mode,
        source: isMod ? 'modrinth' : source,
        q: query,
        version: filterByVersion ? server.version : '',
        category,
        loader: isMod ? loader : '',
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
      const data = await api(`/api/servers/${server.id}/plugins/installed?mode=${mode}`);
      setInstalledList(data);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    setSource('modrinth');
    setCategory('');
    setLoader(isMod && isModServer ? server.type : '');
  }, [mode, server.id]);

  useEffect(() => {
    searchStore();
    loadInstalled();
  }, [server.id, mode, source, category, loader, filterByVersion]);

  async function handleInstall(item) {
    setInstallingId(item.id);
    setMessage('');
    setError('');
    try {
      const res = await api(`/api/servers/${server.id}/plugins/install`, {
        method: 'POST',
        body: {
          mode,
          source: item.source,
          projectId: item.id,
          mcVersion: server.version,
          loader: isMod ? loader : '',
        },
      });
      setInstalledIds((prev) => new Set(prev).add(item.id));
      setMessage(
        `Installed ${res.installed.name} into /${res.installed.folder}. Restart your server to load it.`
      );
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
        body: { filename, mode },
      });
      loadInstalled();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(filename) {
    if (!confirm(`Delete ${filename}?`)) return;
    try {
      await api(
        `/api/servers/${server.id}/plugins/${encodeURIComponent(filename)}?mode=${mode}`,
        { method: 'DELETE' }
      );
      loadInstalled();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-4">
      {!isMod && !isPluginServer && server.type !== 'custom' && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 text-xs">
          This server is running <b className="capitalize">{server.type}</b>. Plugins work on <b>Paper</b>, <b>Purpur</b>, <b>Folia</b>, or <b>Velocity</b> — switch anytime in Settings.
        </div>
      )}
      {isMod && !isModServer && server.type !== 'custom' && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 text-xs">
          This server is running <b className="capitalize">{server.type}</b>. Mods require <b>Fabric</b>, <b>NeoForge</b>, <b>Forge</b>, or <b>Quilt</b> — switch anytime in Settings.
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-claude-elevated border border-claude-border rounded-xl p-1">
          <button
            onClick={() => setView('store')}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition ${
              view === 'store'
                ? 'bg-claude-accent text-claude-accentFg shadow-sm'
                : 'text-claude-muted hover:text-claude-text'
            }`}
          >
            {isMod ? 'Browse Mods' : 'Browse Plugins'}
          </button>
          <button
            onClick={() => {
              setView('installed');
              loadInstalled();
            }}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition ${
              view === 'installed'
                ? 'bg-claude-accent text-claude-accentFg shadow-sm'
                : 'text-claude-muted hover:text-claude-text'
            }`}
          >
            Installed ({installedList.items.length})
          </button>
        </div>

        {view === 'store' && !isMod && (
          <div className="inline-flex bg-claude-elevated border border-claude-border rounded-xl p-1 text-xs">
            <button
              onClick={() => setSource('modrinth')}
              className={`px-3 py-1 rounded-lg font-medium transition ${
                source === 'modrinth'
                  ? 'bg-claude-card text-claude-text shadow-sm'
                  : 'text-claude-muted'
              }`}
            >
              Modrinth
            </button>
            <button
              onClick={() => setSource('hangar')}
              className={`px-3 py-1 rounded-lg font-medium transition ${
                source === 'hangar'
                  ? 'bg-claude-card text-claude-text shadow-sm'
                  : 'text-claude-muted'
              }`}
            >
              Hangar (PaperMC)
            </button>
          </div>
        )}

        {view === 'store' && isMod && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {MOD_LOADERS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setLoader(l.id)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                  loader === l.id
                    ? 'bg-claude-accent/15 text-claude-accent border border-claude-accent/40'
                    : 'bg-claude-elevated text-claude-muted hover:text-claude-text'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {message && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {message}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-500 text-xs">
          {error}
        </div>
      )}

      {view === 'store' ? (
        <>
          <form onSubmit={searchStore} className="card p-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-claude-faint absolute left-3.5 top-2.5" />
                <input
                  className="input pl-10"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    isMod
                      ? 'Search mods (Lithium, Create, Cobblemon, Waystones, Fabric API...)'
                      : 'Search plugins (EssentialsX, WorldEdit, LuckPerms, Geyser...)'
                  }
                />
              </div>
              <button type="submit" disabled={loading} className="btn-primary">
                {loading ? 'Searching...' : 'Search'}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {(isMod || source === 'modrinth') && (
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategory(c.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs transition ${
                        category === c.id
                          ? 'bg-claude-accent/15 text-claude-accent border border-claude-accent/30'
                          : 'bg-claude-elevated text-claude-muted hover:text-claude-text'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              )}

              <label className="flex items-center gap-2 text-xs text-claude-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={filterByVersion}
                  onChange={(e) => setFilterByVersion(e.target.checked)}
                  className="accent-claude-accent"
                />
                Filter for MC {server.version}
              </label>
            </div>
          </form>

          {loading ? (
            <div className="card p-12 text-center text-sm text-claude-muted">
              Searching {isMod ? 'Modrinth Mods' : source === 'hangar' ? 'Hangar' : 'Modrinth'}...
            </div>
          ) : results.length === 0 ? (
            <div className="card p-12 text-center text-sm text-claude-muted">
              No {isMod ? 'mods' : 'plugins'} found. Try a different search or uncheck &ldquo;Filter for MC {server.version}&rdquo;.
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
                        className="w-12 h-12 rounded-xl object-cover bg-claude-elevated shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-claude-elevated flex items-center justify-center text-claude-faint shrink-0">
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
                            className="font-semibold text-sm text-claude-text hover:text-claude-accent inline-flex items-center gap-1 truncate max-w-full"
                          >
                            <span className="truncate">{item.name}</span>
                            <ExternalLink className="w-3 h-3 shrink-0 opacity-60" />
                          </a>
                          <div className="text-[11px] text-claude-faint">
                            by {item.author} · {formatNumber(item.downloads)} downloads
                          </div>
                        </div>
                        <button
                          onClick={() => handleInstall(item)}
                          disabled={isInstalling}
                          className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition ${
                            justInstalled
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                              : 'btn-primary py-1.5 px-3 text-xs'
                          }`}
                        >
                          <Download className="w-3.5 h-3.5" />
                          {isInstalling ? 'Installing...' : justInstalled ? 'Installed' : 'Install'}
                        </button>
                      </div>
                      <p className="text-xs text-claude-muted mt-1.5 line-clamp-2">{item.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-claude-border flex items-center justify-between">
            <div className="text-sm font-medium text-claude-text">
              Installed in <code className="text-claude-accent">/{installedList.folder}</code>
            </div>
            <button onClick={loadInstalled} className="btn-secondary text-xs py-1.5">
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>
          {installedList.items.length === 0 ? (
            <div className="p-10 text-center text-sm text-claude-muted">
              No {installedList.folder} installed yet. Browse the store to install with 1 click!
            </div>
          ) : (
            <div className="divide-y divide-claude-border">
              {installedList.items.map((p) => (
                <div key={p.name} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-medium text-sm truncate ${
                          p.enabled ? 'text-claude-text' : 'text-claude-faint line-through'
                        }`}
                      >
                        {p.name}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase ${
                          p.enabled
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-claude-elevated text-claude-muted'
                        }`}
                      >
                        {p.enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                    <div className="text-xs text-claude-faint mt-0.5">{formatBytes(p.size)}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button onClick={() => handleToggle(p.name)} className="btn-secondary text-xs py-1.5">
                      <Power className="w-3.5 h-3.5" />
                      {p.enabled ? 'Disable' : 'Enable'}
                    </button>
                    <button onClick={() => handleDelete(p.name)} className="btn-danger text-xs py-1.5">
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
