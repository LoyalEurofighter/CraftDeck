import React from 'react';
import {
  Boxes,
  LayoutDashboard,
  Plus,
  Settings,
  LogOut,
  Server,
} from 'lucide-react';

function StatusDot({ status }) {
  if (status === 'running') {
    return <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />;
  }
  if (status === 'starting' || status === 'stopping' || status === 'installing') {
    return <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />;
  }
  return <span className="w-2 h-2 rounded-full bg-slate-600" />;
}

export default function Sidebar({
  panelName,
  servers,
  activeView,
  selectedServerId,
  onSelectDashboard,
  onSelectServer,
  onSelectSettings,
  onOpenCreate,
  onLogout,
  user,
}) {
  return (
    <aside className="w-64 shrink-0 bg-surface-900 border-r border-slate-800/80 flex flex-col h-screen sticky top-0">
      <div className="p-5 flex items-center gap-3 border-b border-slate-800/70">
        <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
          <Boxes className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="font-bold text-base tracking-tight truncate">{panelName || 'CraftDeck'}</div>
          <div className="text-[11px] text-slate-400">Minecraft Panel</div>
        </div>
      </div>

      <div className="p-3">
        <button onClick={onOpenCreate} className="btn-primary w-full py-2.5">
          <Plus className="w-4 h-4" />
          New Server
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 space-y-1">
        <button
          onClick={onSelectDashboard}
          className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
            activeView === 'dashboard'
              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
              : 'text-slate-300 hover:bg-surface-800'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          Dashboard
        </button>

        <div className="pt-4 pb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Servers ({servers.length})
        </div>

        {servers.length === 0 ? (
          <div className="px-3 py-2 text-xs text-slate-500">No servers yet</div>
        ) : (
          servers.map((srv) => {
            const active = activeView === 'server' && selectedServerId === srv.id;
            return (
              <button
                key={srv.id}
                onClick={() => onSelectServer(srv.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm transition ${
                  active
                    ? 'bg-surface-800 text-white border border-slate-700'
                    : 'text-slate-300 hover:bg-surface-850'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Server className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="truncate font-medium">{srv.name}</span>
                </div>
                <StatusDot status={srv.runtime?.status} />
              </button>
            );
          })
        )}
      </nav>

      <div className="p-3 border-t border-slate-800/70 space-y-1">
        <button
          onClick={onSelectSettings}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition ${
            activeView === 'settings'
              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
              : 'text-slate-300 hover:bg-surface-800'
          }`}
        >
          <Settings className="w-4 h-4" />
          Global Settings
        </button>
        <div className="flex items-center justify-between px-3 py-2 text-xs text-slate-400">
          <span className="truncate">Signed in as <b className="text-slate-200">{user?.username}</b></span>
          <button
            onClick={onLogout}
            title="Sign out"
            className="p-1.5 rounded-lg hover:bg-surface-800 text-slate-400 hover:text-rose-300 transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
