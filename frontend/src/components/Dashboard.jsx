import React from 'react';
import {
  Cpu,
  HardDrive,
  MemoryStick,
  Play,
  Square,
  Terminal,
  Plus,
  Users,
  FolderHeart,
} from 'lucide-react';
import { api, formatBytes } from '../api.js';

function Meter({ label, value, sub, icon: Icon }) {
  const pct = Math.min(100, Math.max(0, Number(value) || 0));
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 text-xs font-medium text-claude-muted">
          <Icon className="w-4 h-4 text-claude-accent" />
          {label}
        </div>
        <span className="text-lg font-medium tabular-nums text-claude-text">{pct.toFixed(1)}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-claude-elevated overflow-hidden">
        <div
          className="h-full rounded-full bg-claude-accent transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
      {sub && <div className="mt-2.5 text-xs text-claude-faint">{sub}</div>}
    </div>
  );
}

export default function Dashboard({
  hostStats,
  servers,
  onSelectServer,
  onOpenCreate,
  onRefresh,
}) {
  async function handlePower(e, serverId, action) {
    e.stopPropagation();
    try {
      await api(`/api/servers/${serverId}/power`, {
        method: 'POST',
        body: { action },
      });
      onRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-medium heading-serif text-claude-text">
            Your Minecraft Worlds
          </h1>
          <p className="text-sm text-claude-muted mt-1.5">
            Calm, fast control over your servers, mods, plugins, and home-folder backups.
          </p>
        </div>
        <button onClick={onOpenCreate} className="btn-primary">
          <Plus className="w-4 h-4" />
          New Server
        </button>
      </div>

      {/* Host Resource Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Meter
          label="Host CPU"
          icon={Cpu}
          value={hostStats?.cpuPercent}
          sub={hostStats ? `${hostStats.cpuCores} cores · ${hostStats.hostname}` : 'Loading...'}
        />
        <Meter
          label="Host Memory"
          icon={MemoryStick}
          value={hostStats?.memory?.percent}
          sub={
            hostStats
              ? `${formatBytes(hostStats.memory.used)} / ${formatBytes(hostStats.memory.total)}`
              : 'Loading...'
          }
        />
        <Meter
          label="Home Storage"
          icon={HardDrive}
          value={hostStats?.disk?.percent}
          sub={
            hostStats
              ? `${formatBytes(hostStats.disk.used)} / ${formatBytes(hostStats.disk.total)} used`
              : 'Loading...'
          }
        />
      </div>

      {/* Home Folder Banner */}
      {hostStats?.paths && (
        <div className="card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-claude-muted">
          <div className="flex items-center gap-2.5">
            <FolderHeart className="w-4 h-4 text-claude-accent shrink-0" />
            <span>
              Servers live in your home folder:{' '}
              <code className="text-claude-text bg-claude-elevated px-2 py-0.5 rounded-md">
                {hostStats.paths.hostServersDisplay}
              </code>
            </span>
          </div>
          <span className="text-claude-faint">Owned by your user · Never in /root</span>
        </div>
      )}

      {/* Server Cards */}
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-claude-faint mb-3">
          Servers ({servers.length})
        </h2>
        {servers.length === 0 ? (
          <div className="card p-14 text-center">
            <p className="text-xl heading-serif text-claude-text mb-1.5">
              Ready to launch your first server?
            </p>
            <p className="text-sm text-claude-muted mb-6 max-w-md mx-auto">
              Choose Paper, Purpur, Folia, Fabric, NeoForge, Forge, Quilt, or Vanilla — with 1-click plugins and mods.
            </p>
            <button onClick={onOpenCreate} className="btn-primary">
              <Plus className="w-4 h-4" />
              Create First Server
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {servers.map((srv) => {
              const status = srv.runtime?.status || 'stopped';
              const running = status === 'running' || status === 'starting';
              return (
                <div
                  key={srv.id}
                  onClick={() => onSelectServer(srv.id)}
                  className="card p-5 hover:border-claude-accent/60 cursor-pointer transition group"
                >
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h3 className="text-lg font-medium heading-serif text-claude-text group-hover:text-claude-accent transition">
                          {srv.name}
                        </h3>
                        <span
                          className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full capitalize ${
                            status === 'running'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : status === 'starting' || status === 'installing'
                              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                              : 'bg-claude-elevated text-claude-muted'
                          }`}
                        >
                          {status}
                        </span>
                      </div>
                      <div className="text-xs text-claude-muted mt-1 flex items-center gap-2.5">
                        <span className="capitalize">{srv.type} {srv.version}</span>
                        <span>·</span>
                        <span>Port {srv.port}</span>
                        <span>·</span>
                        <span>{srv.maxRamMb} MB RAM</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!running ? (
                        <button
                          onClick={(e) => handlePower(e, srv.id, 'start')}
                          className="p-2 rounded-xl bg-claude-accent/15 hover:bg-claude-accent/25 text-claude-accent transition"
                          title="Start"
                        >
                          <Play className="w-4 h-4" />
                        </button>
                      ) : (
                        <button
                          onClick={(e) => handlePower(e, srv.id, 'stop')}
                          className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 transition"
                          title="Stop"
                        >
                          <Square className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectServer(srv.id);
                        }}
                        className="p-2 rounded-xl bg-claude-elevated hover:border-claude-borderStrong text-claude-muted hover:text-claude-text transition"
                        title="Open Console"
                      >
                        <Terminal className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-3.5 border-t border-claude-border text-xs">
                    <div className="flex items-center gap-1.5 text-claude-muted">
                      <Users className="w-3.5 h-3.5 text-claude-accent" />
                      <span>{srv.runtime?.playerCount || 0} online</span>
                    </div>
                    <div className="text-claude-muted">
                      CPU: <span className="text-claude-text">{(srv.runtime?.cpuPercent || 0).toFixed(1)}%</span>
                    </div>
                    <div className="text-claude-muted">
                      RAM: <span className="text-claude-text">{formatBytes(srv.runtime?.memoryBytes || 0)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
