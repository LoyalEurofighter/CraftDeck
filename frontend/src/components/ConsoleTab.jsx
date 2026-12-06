import React, { useEffect, useRef, useState } from 'react';
import { Send, Trash2, Cpu, MemoryStick, Users } from 'lucide-react';
import { api, formatBytes } from '../api.js';

function colorizeLine(line) {
  if (line.startsWith('[CraftDeck]')) return 'text-emerald-400';
  if (line.startsWith('> ')) return 'text-sky-300 font-semibold';
  if (/ERROR|STDERR|Exception|FATAL/i.test(line)) return 'text-rose-400';
  if (/WARN/i.test(line)) return 'text-amber-300';
  return 'text-slate-200';
}

export default function ConsoleTab({ server, logs, onClearLogs }) {
  const [cmd, setCmd] = useState('');
  const [history, setHistory] = useState([]);
  const [histIdx, setHistIdx] = useState(-1);
  const [autoScroll, setAutoScroll] = useState(true);
  const bottomRef = useRef(null);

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
      {/* Live Server Resource Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="card p-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Cpu className="w-4 h-4 text-emerald-400" />
            CPU Usage
          </div>
          <span className="text-sm font-bold tabular-nums">
            {(server.runtime?.cpuPercent || 0).toFixed(1)}%
          </span>
        </div>
        <div className="card p-3.5">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="flex items-center gap-2 text-slate-400">
              <MemoryStick className="w-4 h-4 text-sky-400" />
              RAM
            </span>
            <span className="font-bold tabular-nums">
              {formatBytes(server.runtime?.memoryBytes || 0)} / {server.maxRamMb} MB
            </span>
          </div>
          <div className="h-1.5 bg-surface-950 rounded-full overflow-hidden">
            <div className="h-full bg-sky-500 transition-all duration-300" style={{ width: `${ramPct}%` }} />
          </div>
        </div>
        <div className="card p-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Users className="w-4 h-4 text-violet-400" />
            Players Online
          </div>
          <span className="text-sm font-bold tabular-nums">
            {server.runtime?.playerCount || 0}
          </span>
        </div>
      </div>

      {/* Terminal */}
      <div className="card overflow-hidden flex flex-col">
        <div className="px-4 py-2.5 border-b border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
          <span className="font-mono">Live Console — {server.slug}</span>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={autoScroll}
                onChange={(e) => setAutoScroll(e.target.checked)}
                className="accent-emerald-500"
              />
              Auto-scroll
            </label>
            <button onClick={onClearLogs} className="hover:text-slate-200 flex items-center gap-1">
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
        </div>

        <div className="h-[430px] overflow-y-auto bg-[#070b12] p-4 font-mono text-xs leading-relaxed space-y-0.5">
          {logs.length === 0 ? (
            <div className="text-slate-600">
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

        <form onSubmit={handleSend} className="p-3 border-t border-slate-800/80 bg-surface-900 flex gap-2">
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
    </div>
  );
}
