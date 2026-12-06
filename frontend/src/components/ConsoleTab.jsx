import React, { useEffect, useRef, useState } from 'react';
import { Send, Trash2, Cpu, MemoryStick, Users, AlertTriangle, FileWarning, X } from 'lucide-react';
import { api, formatBytes } from '../api.js';

function colorizeLine(line) {
  if (line.startsWith('[CraftDeck]')) return 'text-[#e2e2de] font-medium';
  if (line.startsWith('> ')) return 'text-sky-300 font-semibold';
  if (/ERROR|STDERR|Exception|FATAL/i.test(line)) return 'text-rose-400';
  if (/WARN/i.test(line)) return 'text-amber-300';
  return 'text-[#d4d3ce]';
}

export default function ConsoleTab({ server, logs, onClearLogs }) {
  const [cmd, setCmd] = useState('');
  const [history, setHistory] = useState([]);
  const [histIdx, setHistIdx] = useState(-1);
  const [autoScroll, setAutoScroll] = useState(true);
  const [dismissedCrashAt, setDismissedCrashAt] = useState('');
  const [showCrashModal, setShowCrashModal] = useState(false);
  const [crashReports, setCrashReports] = useState([]);
  const [selectedReport, setSelectedReport] = useState(null);
  const [loadingReports, setLoadingReports] = useState(false);
  const bottomRef = useRef(null);

  const lastCrash = server.runtime?.lastCrash || null;
  const showCrashBanner = Boolean(lastCrash && lastCrash.at !== dismissedCrashAt);

  async function openCrashReports() {
    setShowCrashModal(true);
    setLoadingReports(true);
    setSelectedReport(null);
    try {
      const data = await api(`/api/servers/${server.id}/crash-reports`);
      const list = data.reports || [];
      setCrashReports(list);
      if (list.length > 0) {
        const latest = await api(
          `/api/servers/${server.id}/crash-reports/${encodeURIComponent(list[0].name)}`
        );
        setSelectedReport(latest);
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setLoadingReports(false);
    }
  }

  async function selectCrashReport(name) {
    try {
      const data = await api(
        `/api/servers/${server.id}/crash-reports/${encodeURIComponent(name)}`
      );
      setSelectedReport(data);
    } catch (err) {
      alert(err.message);
    }
  }

  useEffect(() => {
    if (autoScroll) {
      bottomRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [logs, autoScroll]);

  const isRunning =
    server.runtime?.status === 'running' || server.runtime?.status === 'starting';

  async function handleSend(e) {
    e.preventDefault();
    const trimmed = cmd.trim();
    if (!trimmed) return;
    setCmd('');
    setHistory((prev) => [trimmed, ...prev.slice(0, 49)]);
    setHistIdx(-1);
    try {
      await api(`/api/servers/${server.id}/command`, {
        method: 'POST',
        body: { command: trimmed },
      });
    } catch (err) {
      alert(err.message);
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length > 0) {
        const next = Math.min(history.length - 1, histIdx + 1);
        setHistIdx(next);
        setCmd(history[next]);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (histIdx <= 0) {
        setHistIdx(-1);
        setCmd('');
      } else {
        const next = histIdx - 1;
        setHistIdx(next);
        setCmd(history[next]);
      }
    }
  }

  const maxRamBytes = (server.maxRamMb || 2048) * 1024 * 1024;
  const ramPct = Math.min(100, ((server.runtime?.memoryBytes || 0) / maxRamBytes) * 100);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="card p-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-claude-muted">
            <Cpu className="w-4 h-4 text-claude-accent" />
            CPU Usage
          </div>
          <span className="text-sm font-semibold tabular-nums text-claude-text">
            {(server.runtime?.cpuPercent || 0).toFixed(1)}%
          </span>
        </div>
        <div className="card p-4">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="flex items-center gap-2 text-claude-muted">
              <MemoryStick className="w-4 h-4 text-claude-accent" />
              RAM
            </span>
            <span className="font-semibold tabular-nums text-claude-text">
              {formatBytes(server.runtime?.memoryBytes || 0)} / {server.maxRamMb} MB
            </span>
          </div>
          <div className="h-1.5 bg-claude-elevated rounded-full overflow-hidden">
            <div className="h-full bg-claude-accent transition-all duration-300" style={{ width: `${ramPct}%` }} />
          </div>
        </div>
        <div className="card p-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-claude-muted">
            <Users className="w-4 h-4 text-claude-accent" />
            Players Online
          </div>
          <span className="text-sm font-semibold tabular-nums text-claude-text">
            {server.runtime?.playerCount || 0}
          </span>
        </div>
      </div>

      {showCrashBanner && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-rose-400">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-rose-300">
                Server crashed unexpectedly (exit code {lastCrash.code ?? 'null'}
                {lastCrash.signal ? `, signal ${lastCrash.signal}` : ''})
              </div>
              <div className="mt-0.5 text-rose-400/90">
                {lastCrash.restartScheduled
                  ? `Auto-restarting in ${lastCrash.nextRetryInSec}s (attempt ${lastCrash.attempt}/${lastCrash.maxAttempts}).`
                  : server.autoRestart
                  ? `Auto-restart paused after ${lastCrash.attempt} crashes in ${server.restartWindowMinutes || 5}m.`
                  : 'Auto-restart is disabled. Enable it in Settings to recover automatically.'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={openCrashReports} className="btn-secondary text-xs py-1.5">
              <FileWarning className="w-3.5 h-3.5 text-rose-400" />
              View Crash Reports
            </button>
            <button
              onClick={() => setDismissedCrashAt(lastCrash.at)}
              className="p-1 text-rose-400 hover:text-rose-200"
              title="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <div className="card overflow-hidden flex flex-col">
        <div className="px-4 py-2.5 border-b border-claude-border flex items-center justify-between text-xs text-claude-muted">
          <span className="font-mono">Live Console — {server.slug}</span>
          <div className="flex items-center gap-3">
            <button
              onClick={openCrashReports}
              className="hover:text-claude-text flex items-center gap-1"
            >
              <FileWarning className="w-3.5 h-3.5" />
              Crash Reports
            </button>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={autoScroll}
                onChange={(e) => setAutoScroll(e.target.checked)}
                className="accent-claude-accent"
              />
              Auto-scroll
            </label>
            <button onClick={onClearLogs} className="hover:text-claude-text flex items-center gap-1">
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
        </div>

        <div className="h-[430px] overflow-y-auto bg-[#141311] p-4 font-mono text-xs leading-relaxed space-y-0.5">
          {logs.length === 0 ? (
            <div className="text-[#6f6b63]">
              Console output will appear here when the server starts...
            </div>
          ) : (
            logs.map((entry, idx) => (
              <div key={idx} className={`whitespace-pre-wrap break-words ${colorizeLine(entry.line)}`}>
                {entry.line}
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSend} className="p-3 border-t border-claude-border bg-claude-card flex gap-2">
          <input
            className="input font-mono text-xs"
            value={cmd}
            onChange={(e) => setCmd(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={!isRunning}
            placeholder={
              isRunning
                ? 'Type a server command (e.g. list, op Steve, say Hello)...'
                : 'Start the server to send console commands'
            }
          />
          <button type="submit" disabled={!isRunning || !cmd.trim()} className="btn-primary shrink-0">
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </div>

      {showCrashModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl card p-5 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium heading-serif text-claude-text flex items-center gap-2">
                <FileWarning className="w-4 h-4 text-rose-400" />
                Crash Reports — {server.name}
              </h3>
              <button
                onClick={() => setShowCrashModal(false)}
                className="p-1.5 rounded-lg hover:bg-claude-elevated text-claude-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {loadingReports ? (
              <div className="py-12 text-center text-sm text-claude-faint">Loading crash reports...</div>
            ) : crashReports.length === 0 ? (
              <div className="py-12 text-center text-sm text-claude-faint">
                No crash reports found in <span className="font-mono">crash-reports/</span>.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 min-h-0 flex-1 overflow-hidden">
                <div className="border border-claude-border rounded-xl overflow-y-auto divide-y divide-claude-border max-h-[55vh]">
                  {crashReports.map((r) => (
                    <button
                      key={r.name}
                      onClick={() => selectCrashReport(r.name)}
                      className={`w-full text-left px-3 py-2.5 text-xs transition ${
                        selectedReport?.name === r.name
                          ? 'bg-claude-accent/15 text-claude-text'
                          : 'hover:bg-claude-elevated text-claude-muted'
                      }`}
                    >
                      <div className="font-mono truncate">{r.name}</div>
                      <div className="text-[11px] text-claude-faint mt-0.5">
                        {formatBytes(r.size)} · {new Date(r.modifiedAt).toLocaleString()}
                      </div>
                    </button>
                  ))}
                </div>
                <div className="md:col-span-2 bg-[#141311] border border-claude-border rounded-xl p-3 overflow-auto max-h-[55vh]">
                  <pre className="font-mono text-[11px] leading-relaxed text-[#d4d3ce] whitespace-pre-wrap break-words">
                    {selectedReport?.content || 'Select a crash report to view.'}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
