import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, createWsUrl, getToken, setToken } from './api.js';
import AuthScreen from './components/AuthScreen.jsx';
import Sidebar from './components/Sidebar.jsx';
import Dashboard from './components/Dashboard.jsx';
import ServerDetail from './components/ServerDetail.jsx';
import GlobalSettings from './components/GlobalSettings.jsx';
import CreateServerModal from './components/CreateServerModal.jsx';

export default function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('craftdeck_theme') || 'dark');
  const [authStatus, setAuthStatus] = useState({ loading: true, needsSetup: false, panelName: 'CraftDeck' });
  const [user, setUser] = useState(null);
  const [servers, setServers] = useState([]);
  const [hostStats, setHostStats] = useState(null);
  const [updateStatus, setUpdateStatus] = useState(null);
  const [activeView, setActiveView] = useState('dashboard'); // dashboard | server | settings
  const [selectedServerId, setSelectedServerId] = useState(null);
  const [logsByServer, setLogsByServer] = useState({});
  const [showCreate, setShowCreate] = useState(false);
  const wsRef = useRef(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('craftdeck_theme', theme);
  }, [theme]);

  const checkAuth = useCallback(async () => {
    try {
      const st = await api('/api/auth/status');
      setAuthStatus({ loading: false, needsSetup: st.needsSetup, panelName: st.panelName || 'CraftDeck' });
      if (!st.needsSetup && getToken()) {
        try {
          const me = await api('/api/auth/me');
          setUser(me.user);
        } catch {
          setUser(null);
        }
      }
    } catch {
      setAuthStatus({ loading: false, needsSetup: false, panelName: 'CraftDeck' });
    }
  }, []);

  useEffect(() => {
    checkAuth();
    const onUnauth = () => setUser(null);
    window.addEventListener('craftdeck:unauthorized', onUnauth);
    return () => window.removeEventListener('craftdeck:unauthorized', onUnauth);
  }, [checkAuth]);

  const loadServers = useCallback(async () => {
    if (!user) return;
    try {
      const data = await api('/api/servers');
      setServers(data.servers || []);
    } catch {
      // ignore
    }
  }, [user]);

  const loadStats = useCallback(async () => {
    if (!user) return;
    try {
      const stats = await api('/api/system/stats');
      setHostStats(stats);
    } catch {
      // ignore
    }
  }, [user]);

  const loadUpdateStatus = useCallback(async () => {
    if (!user) return;
    try {
      const st = await api('/api/system/update-status');
      setUpdateStatus(st);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    loadServers();
    loadStats();
    loadUpdateStatus();
    const statsIv = setInterval(loadStats, 5000);
    const updIv = setInterval(loadUpdateStatus, 180000);
    return () => {
      clearInterval(statsIv);
      clearInterval(updIv);
    };
  }, [user, loadServers, loadStats, loadUpdateStatus]);

  useEffect(() => {
    if (!user || !selectedServerId) return;
    api(`/api/servers/${selectedServerId}`)
      .then((d) => {
        if (d.server?.logs) {
          setLogsByServer((prev) => ({ ...prev, [selectedServerId]: d.server.logs }));
        }
      })
      .catch(() => {});
  }, [user, selectedServerId]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    let reconnectTimer = null;

    function connect() {
      if (!alive) return;
      const ws = new WebSocket(createWsUrl());
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'console') {
            setLogsByServer((prev) => {
              const existing = prev[msg.serverId] || [];
              const next = [...existing, msg.entry].slice(-500);
              return { ...prev, [msg.serverId]: next };
            });
          } else if (msg.type === 'status') {
            setServers((prev) =>
              prev.map((s) => (s.id === msg.serverId ? { ...s, runtime: msg.runtime } : s))
            );
          } else if (msg.type === 'stats') {
            setServers((prev) =>
              prev.map((s) =>
                s.id === msg.serverId
                  ? {
                      ...s,
                      runtime: {
                        ...(s.runtime || {}),
                        cpuPercent: msg.cpuPercent,
                        memoryBytes: msg.memoryBytes,
                      },
                    }
                  : s
              )
            );
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        if (alive) reconnectTimer = setTimeout(connect, 2500);
      };
    }

    connect();
    return () => {
      alive = false;
      clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [user]);

  function handleLogout() {
    setToken('');
    setUser(null);
  }

  if (authStatus.loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-claude-muted bg-claude-bg">
        Loading CraftDeck...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        needsSetup={authStatus.needsSetup}
        panelName={authStatus.panelName}
        onAuthenticated={(u) => {
          setUser(u);
          setAuthStatus((s) => ({ ...s, needsSetup: false }));
        }}
      />
    );
  }

  const selectedServer = servers.find((s) => s.id === selectedServerId) || null;

  return (
    <div className="min-h-screen flex bg-claude-bg text-claude-text">
      <Sidebar
        panelName={authStatus.panelName}
        servers={servers}
        activeView={activeView}
        selectedServerId={selectedServerId}
        onSelectDashboard={() => setActiveView('dashboard')}
        onSelectServer={(id) => {
          setSelectedServerId(id);
          setActiveView('server');
        }}
        onSelectSettings={() => setActiveView('settings')}
        onOpenCreate={() => setShowCreate(true)}
        onLogout={handleLogout}
        user={user}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        updateStatus={updateStatus}
      />

      <main className="flex-1 min-w-0 p-7 lg:p-10 max-w-6xl mx-auto w-full">
        {activeView === 'dashboard' && (
          <Dashboard
            hostStats={hostStats}
            servers={servers}
            onSelectServer={(id) => {
              setSelectedServerId(id);
              setActiveView('server');
            }}
            onOpenCreate={() => setShowCreate(true)}
            onRefresh={loadServers}
          />
        )}

        {activeView === 'server' && selectedServer && (
          <ServerDetail
            server={selectedServer}
            logs={logsByServer[selectedServer.id] || []}
            onClearLogs={() =>
              setLogsByServer((prev) => ({ ...prev, [selectedServer.id]: [] }))
            }
            onRefresh={loadServers}
            onDeleted={() => {
              setSelectedServerId(null);
              setActiveView('dashboard');
              loadServers();
            }}
          />
        )}

        {activeView === 'settings' && (
          <GlobalSettings
            updateStatus={updateStatus}
            onRefreshUpdate={loadUpdateStatus}
            onSettingsChanged={(s) => {
              if (s.panelName) {
                setAuthStatus((prev) => ({ ...prev, panelName: s.panelName }));
              }
              loadServers();
            }}
          />
        )}
      </main>

      {showCreate && (
        <CreateServerModal
          onClose={() => setShowCreate(false)}
          onCreated={(srv) => {
            setShowCreate(false);
            loadServers();
            setSelectedServerId(srv.id);
            setActiveView('server');
          }}
        />
      )}
    </div>
  );
}
