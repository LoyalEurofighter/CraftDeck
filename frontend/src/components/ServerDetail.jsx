import React, { useState } from 'react';
import {
  Play,
  Square,
  RotateCw,
  Skull,
  Terminal,
  Package,
  Puzzle,
  FileCode2,
  Archive,
  Clock,
  FolderOpen,
  Sliders,
  Users,
  Settings,
} from 'lucide-react';
import { api } from '../api.js';
import ConsoleTab from './ConsoleTab.jsx';
import PluginStoreTab from './PluginStoreTab.jsx';
import PluginConfigsTab from './PluginConfigsTab.jsx';
import BackupsTab from './BackupsTab.jsx';
import SchedulesTab from './SchedulesTab.jsx';
import FilesTab from './FilesTab.jsx';
import PropertiesTab from './PropertiesTab.jsx';
import PlayersTab from './PlayersTab.jsx';
import ServerSettingsTab from './ServerSettingsTab.jsx';

const TABS = [
  { id: 'console', label: 'Console', icon: Terminal },
  { id: 'plugins', label: 'Plugin Store', icon: Package },
  { id: 'mods', label: 'Mod Store', icon: Puzzle },
  { id: 'configs', label: 'Plugin Configs', icon: FileCode2 },
  { id: 'backups', label: 'Backups', icon: Archive },
  { id: 'schedules', label: 'Schedules', icon: Clock },
  { id: 'files', label: 'Files', icon: FolderOpen },
  { id: 'properties', label: 'Properties', icon: Sliders },
  { id: 'players', label: 'Players', icon: Users },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function ServerDetail({
  server,
  logs,
  onClearLogs,
  onRefresh,
  onDeleted,
}) {
  const [activeTab, setActiveTab] = useState('console');
  const [busyAction, setBusyAction] = useState('');

  const status = server.runtime?.status || 'stopped';
  const running = status === 'running' || status === 'starting';

  async function power(action) {
    setBusyAction(action);
    try {
      await api(`/api/servers/${server.id}/power`, {
        method: 'POST',
        body: { action },
      });
      onRefresh();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusyAction('');
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="card p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-medium heading-serif text-claude-text">
              {server.name}
            </h1>
            <span
              className={`text-xs font-medium px-2.5 py-0.5 rounded-full capitalize ${
                status === 'running'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : status === 'starting' || status === 'stopping' || status === 'installing'
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'bg-claude-elevated text-claude-muted'
              }`}
            >
              {status}
            </span>
          </div>
          <div className="text-xs text-claude-muted mt-1.5 flex flex-wrap items-center gap-2.5">
            <span className="capitalize">{server.type} {server.version}</span>
            <span>·</span>
            <span>Port {server.port}</span>
            <span>·</span>
            <span className="font-mono text-claude-faint">{server.dir}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => power('start')}
            disabled={running || status === 'installing' || !!busyAction}
            className="btn-primary"
          >
            <Play className="w-4 h-4" />
            Start
          </button>
          <button
            onClick={() => power('restart')}
            disabled={!running || !!busyAction}
            className="btn-secondary"
          >
            <RotateCw className="w-4 h-4" />
            Restart
          </button>
          <button
            onClick={() => power('stop')}
            disabled={!running || !!busyAction}
            className="btn-secondary"
          >
            <Square className="w-4 h-4" />
            Stop
          </button>
          <button
            onClick={() => power('kill')}
            disabled={!running || !!busyAction}
            className="btn-danger"
            title="Force Kill"
          >
            <Skull className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium shrink-0 transition ${
                active
                  ? 'bg-claude-accent text-claude-accentFg shadow-sm'
                  : 'bg-claude-card text-claude-muted hover:text-claude-text border border-claude-border'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Active Tab */}
      {activeTab === 'console' && (
        <ConsoleTab server={server} logs={logs} onClearLogs={onClearLogs} />
      )}
      {activeTab === 'plugins' && <PluginStoreTab server={server} mode="plugin" />}
      {activeTab === 'mods' && <PluginStoreTab server={server} mode="mod" />}
      {activeTab === 'configs' && <PluginConfigsTab server={server} />}
      {activeTab === 'backups' && (
        <BackupsTab server={server} onServerUpdated={onRefresh} />
      )}
      {activeTab === 'schedules' && <SchedulesTab server={server} />}
      {activeTab === 'files' && <FilesTab server={server} />}
      {activeTab === 'properties' && <PropertiesTab server={server} />}
      {activeTab === 'players' && <PlayersTab server={server} />}
      {activeTab === 'settings' && (
        <ServerSettingsTab
          server={server}
          onUpdated={onRefresh}
          onDeleted={onDeleted}
        />
      )}
    </div>
  );
}
