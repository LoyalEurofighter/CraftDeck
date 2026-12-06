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

function Meter({ label, value, sub, icon: Icon, color = 'bg-emerald-500' }) {
  const pct = Math.min(100, Math.max(0, Number(value) || 0));
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2.5 text-sm text-slate-300 font-medium">
          <Icon className="w-4 h-4 text-emerald-400" />
          {label}
        </div>
        <span className="text-lg font-bold tabular-nums">{pct.toFixed(1)}%</span>
      </div>
      <div className="h-2 rounded-full bg-surface-950 overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${pct}%` }} />
      </div>
      {sub && <div className="mt-2 text-xs text-slate-400">{sub}</div>}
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-slate-400">
            Host overview and quick controls for all Minecraft servers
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
          color="bg-sky-500"
          sub={
            hostStats
              ? `${formatBytes(hostStats.memory.used)} / ${formatBytes(hostStats.memory.total)}`
              : 'Loading...'
          }
        />
        <Meter
          label="Storage (Home)"
          icon={HardDrive}
          value={hostStats?.disk?.percent}
          color="bg-violet-500"
          sub={
            hostStats
              ? `${formatBytes(hostStats.disk.used)} / ${formatBytes(hostStats.disk.total)} used`
              : 'Loading...'
          }
        />
      </div>

      {/* Home Folder Storage Info */}
      {hostStats?.paths && (
        <div className="card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex items-center gap-2.5">
            <FolderHeart className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Servers stored in your home folder:{' '}
              <code className="text-emerald-300 bg-surface-950 px-2 py-0.5 rounded-md">
                {hostStats.paths.hostServersDisplay}
              </code>
            </span>
          </div>
          <span className="text-slate-500">Not stored in /root or /var</span>
        </div>
      )}

      {/* Server Cards */}
      <div>
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-3">
          Your Servers
        </h2>
        {servers.length === 0 ? (
          <div className="card p-12 text-center">
            <p className="text-slate-300 font-medium mb-1">No Minecraft servers yet</p>
            <p className="text-xs text-slate-500 mb-5">
              Create your first Paper, Purpur, Vanilla, or Fabric server in seconds.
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
                  className="card p-5 hover:border-emerald-500/40 cursor-pointer transition group"
                >
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h3 className="font-bold text-base group-hover:text-emerald-300 transition">
                          {srv.name}
                        </h3>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full uppercase ${
                            status === 'running'
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : status === 'starting' || status === 'installing'
                              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {status}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-1 flex items-center gap-3">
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
                          className="p-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 transition"
                          title="Start"
                        >
                          <Play className="w-4 h-4" />
                        </button>
                      ) : (
                        <button
                          onClick={(e) => handlePower(e, srv.id, 'stop')}
                          className="p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 transition"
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
                        className="p-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-slate-300 transition"
                        title="Open Console"
                      >
                        <Terminal className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-800/70 text-xs">
                    <div className="flex items-center gap-1.5 text-slate-400">
                      <Users className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{srv.runtime?.playerCount || 0} online</span>
                    </div>
                    <div className="text-slate-400">
                      CPU: <span className="text-slate-200">{(srv.runtime?.cpuPercent || 0).toFixed(1)}%</span>
                    </div>
                    <div className="text-slate-400">
                      RAM: <span className="text-slate-200">{formatBytes(srv.runtime?.memoryBytes || 0)}</span>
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
