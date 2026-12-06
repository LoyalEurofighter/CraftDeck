import React, { useEffect, useState } from 'react';
import {
  FileCode2,
  Search,
  Save,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  FolderCog,
} from 'lucide-react';
import { api, formatBytes } from '../api.js';

export default function PluginConfigsTab({ server }) {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState({});

  const [selectedFile, setSelectedFile] = useState(null);
  const [content, setContent] = useState('');
  const [originalContent, setOriginalContent] = useState('');
  const [loadingFile, setLoadingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [error, setError] = useState('');

  const hasChanges = selectedFile && content !== originalContent;

  async function loadConfigList() {
    setLoading(true);
    setError('');
    try {
      const data = await api(`/api/servers/${server.id}/plugin-configs`);
      setGroups(data.groups || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setSelectedFile(null);
    setContent('');
    setOriginalContent('');
    loadConfigList();
  }, [server.id]);

  async function openConfig(file) {
    if (hasChanges && !confirm('You have unsaved changes. Discard them?')) {
      return;
    }
    setSelectedFile(file);
    setLoadingFile(true);
    setSavedNotice('');
    setError('');
    try {
      const data = await api(
        `/api/servers/${server.id}/files/content?path=${encodeURIComponent(file.relPath)}`
      );
      setContent(data.content ?? '');
      setOriginalContent(data.content ?? '');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingFile(false);
    }
  }

  async function handleSave() {
    if (!selectedFile) return;
    setSaving(true);
    setSavedNotice('');
    setError('');
    try {
      await api(`/api/servers/${server.id}/files/content`, {
        method: 'PUT',
        body: { path: selectedFile.relPath, content },
      });
      setOriginalContent(content);
      setSavedNotice(`Saved ${selectedFile.relPath}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function handleEditorKeyDown(e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (hasChanges && !saving) handleSave();
    }
  }

  const q = search.trim().toLowerCase();
  const filteredGroups = groups
    .map((g) => {
      if (!q) return g;
      const groupMatches = g.name.toLowerCase().includes(q);
      const matchingFiles = groupMatches
        ? g.files
        : g.files.filter(
            (f) =>
              f.name.toLowerCase().includes(q) ||
              f.relPath.toLowerCase().includes(q)
          );
      return matchingFiles.length > 0 ? { ...g, files: matchingFiles } : null;
    })
    .filter(Boolean);

  const totalFiles = groups.reduce((acc, g) => acc + g.files.length, 0);

  return (
    <div className="space-y-4">
      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-500 text-xs">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Sidebar: All Plugin & Mod Configs */}
        <div className="lg:col-span-4 card overflow-hidden flex flex-col max-h-[640px]">
          <div className="p-3.5 border-b border-claude-border space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium text-claude-text">
                <FolderCog className="w-4 h-4 text-claude-accent" />
                Configs ({totalFiles})
              </div>
              <button
                onClick={loadConfigList}
                className="p-1.5 rounded-lg hover:bg-claude-elevated text-claude-muted hover:text-claude-text transition"
                title="Refresh config list"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-claude-faint absolute left-3 top-2.5" />
              <input
                className="input pl-8 py-1.5 text-xs"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter plugins or config files..."
              />
            </div>
          </div>

          <div className="overflow-y-auto flex-1 divide-y divide-claude-border">
            {loading ? (
              <div className="p-8 text-center text-xs text-claude-faint">
                Scanning plugin &amp; mod configs...
              </div>
            ) : filteredGroups.length === 0 ? (
              <div className="p-8 text-center text-xs text-claude-faint space-y-1.5">
                <p className="text-claude-muted font-medium">No config files found</p>
                <p>
                  Install plugins or mods and start your server once so they generate their config files.
                </p>
              </div>
            ) : (
              filteredGroups.map((group) => {
                const isCollapsed = Boolean(collapsed[group.name]);
                return (
                  <div key={`${group.source}-${group.name}`}>
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsed((prev) => ({
                          ...prev,
                          [group.name]: !prev[group.name],
                        }))
                      }
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 bg-claude-elevated/40 hover:bg-claude-elevated text-left transition"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isCollapsed ? (
                          <ChevronRight className="w-3.5 h-3.5 text-claude-faint shrink-0" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-claude-faint shrink-0" />
                        )}
                        <span className="text-xs font-semibold text-claude-text truncate">
                          {group.name}
                        </span>
                      </div>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-claude-elevated text-claude-faint shrink-0">
                        {group.files.length}
                      </span>
                    </button>

                    {!isCollapsed && (
                      <div className="py-1">
                        {group.files.map((file) => {
                          const active = selectedFile?.relPath === file.relPath;
                          return (
                            <button
                              key={file.relPath}
                              type="button"
                              onClick={() => openConfig(file)}
                              className={`w-full px-4 py-2 flex items-center justify-between gap-2 text-left text-xs transition ${
                                active
                                  ? 'bg-claude-accent/15 text-claude-text font-medium'
                                  : 'text-claude-muted hover:bg-claude-elevated/50 hover:text-claude-text'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-70" />
                                <span className="truncate font-mono">{file.subPath || file.name}</span>
                              </div>
                              <span className="text-[10px] text-claude-faint shrink-0">
                                {formatBytes(file.size)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: Inline Config Editor */}
        <div className="lg:col-span-8 card overflow-hidden flex flex-col min-h-[540px]">
          {!selectedFile ? (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
              <FileCode2 className="w-10 h-10 text-claude-faint mb-3" />
              <h3 className="text-xl font-medium heading-serif text-claude-text">
                Select a plugin config to edit
              </h3>
              <p className="text-xs text-claude-muted mt-1.5 max-w-sm">
                Pick any YAML, JSON, TOML, or properties file from the list on the left. Press <kbd className="px-1.5 py-0.5 rounded bg-claude-elevated border border-claude-border text-[10px]">Ctrl+S</kbd> to save quickly.
              </p>
            </div>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-claude-border flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-claude-text font-medium truncate">
                      {selectedFile.relPath}
                    </span>
                    {hasChanges && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 font-medium">
                        Unsaved
                      </span>
                    )}
                  </div>
                  {savedNotice && (
                    <div className="text-[11px] text-emerald-500 flex items-center gap-1 mt-0.5">
                      <CheckCircle2 className="w-3 h-3" />
                      {savedNotice}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openConfig(selectedFile)}
                    disabled={loadingFile}
                    className="btn-secondary text-xs py-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingFile ? 'animate-spin' : ''}`} />
                    Reload
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={!hasChanges || saving}
                    className="btn-primary text-xs py-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Saving...' : 'Save Config'}
                  </button>
                </div>
              </div>

              {loadingFile ? (
                <div className="flex-1 flex items-center justify-center text-xs text-claude-faint">
                  Loading file...
                </div>
              ) : (
                <textarea
                  className="flex-1 min-h-[540px] w-full bg-[#11100f] p-4 font-mono text-xs leading-relaxed text-[#ecebe6] focus:outline-none resize-none"
                  value={content}
                  onChange={(e) => {
                    setContent(e.target.value);
                    setSavedNotice('');
                  }}
                  onKeyDown={handleEditorKeyDown}
                  spellCheck={false}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
