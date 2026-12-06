import React from 'react';
import {
  Sparkles,
  LayoutDashboard,
  Plus,
  Settings,
  LogOut,
  Server,
  Sun,
  Moon,
  ArrowUpCircle,
} from 'lucide-react';

function StatusDot({ status }) {
  if (status === 'running') {
    return <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />;
  }
  if (status === 'starting' || status === 'stopping' || status === 'installing') {
    return <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />;
  }
  return <span className="w-2 h-2 rounded-full bg-claude-faint/50 shrink-0" />;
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
  theme,
  onToggleTheme,
  updateStatus,
}) {
  return (
    <aside className="w-64 shrink-0 bg-claude-sidebar border-r border-claude-border flex flex-col h-screen sticky top-0">
      <div className="px-5 pt-5 pb-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-claude-accent/15 text-claude-accent flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="text-xl font-medium heading-serif truncate text-claude-text">
            {panelName || 'CraftDeck'}
          </span>
        </div>
        <button
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className="p-2 rounded-xl hover:bg-claude-elevated text-claude-muted hover:text-claude-text transition"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      <div className="px-3 pb-3">
        <button onClick={onOpenCreate} className="btn-primary w-full py-2.5">
          <Plus className="w-4 h-4" />
          New Server
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 space-y-1">
        <button
          onClick={onSelectDashboard}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition ${
            activeView === 'dashboard'
              ? 'bg-claude-elevated text-claude-text'
              : 'text-claude-muted hover:bg-claude-elevated/60 hover:text-claude-text'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          Overview
        </button>

        <div className="pt-5 pb-1.5 px-3 text-[11px] font-medium text-claude-faint">
          Your Servers
        </div>

        {servers.length === 0 ? (
          <div className="px-3 py-2 text-xs text-claude-faint">No servers created yet</div>
        ) : (
          servers.map((srv) => {
            const active = activeView === 'server' && selectedServerId === srv.id;
            return (
              <button
                key={srv.id}
                onClick={() => onSelectServer(srv.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-sm transition ${
                  active
                    ? 'bg-claude-elevated text-claude-text font-medium'
                    : 'text-claude-muted hover:bg-claude-elevated/60 hover:text-claude-text'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Server className="w-4 h-4 opacity-70 shrink-0" />
                  <span className="truncate">{srv.name}</span>
                </div>
                <StatusDot status={srv.runtime?.status} />
              </button>
            );
          })
        )}
      </nav>

      <div className="p-3 border-t border-claude-border space-y-1">
        {updateStatus?.updateAvailable && (
          <button
            onClick={onSelectSettings}
            className="w-full mb-1 px-3 py-2 rounded-xl bg-claude-accent/15 border border-claude-accent/30 text-claude-accent text-xs font-medium flex items-center gap-2 hover:bg-claude-accent/20 transition"
          >
            <ArrowUpCircle className="w-4 h-4 shrink-0" />
            <span className="truncate">Update available ({updateStatus.latestCommit})</span>
          </button>
        )}

        <button
          onClick={onSelectSettings}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition ${
            activeView === 'settings'
              ? 'bg-claude-elevated text-claude-text font-medium'
              : 'text-claude-muted hover:bg-claude-elevated/60 hover:text-claude-text'
          }`}
        >
          <Settings className="w-4 h-4" />
          Settings &amp; Updates
        </button>

        <div className="flex items-center justify-between px-3 py-2 text-xs text-claude-muted">
          <span className="truncate">
            <b className="text-claude-text font-medium">{user?.username}</b>
          </span>
          <button
            onClick={onLogout}
            title="Sign out"
            className="p-1.5 rounded-lg hover:bg-claude-elevated text-claude-muted hover:text-rose-500 transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
