import React, { useState } from 'react';
import { Users, Shield, Ban, UserX, UserPlus } from 'lucide-react';
import { api } from '../api.js';

export default function PlayersTab({ server }) {
  const [targetName, setTargetName] = useState('');
  const [feedback, setFeedback] = useState('');
  const players = server.runtime?.players || [];
  const isRunning = server.runtime?.status === 'running';

  async function runCmd(command) {
    setFeedback('');
    try {
      await api(`/api/servers/${server.id}/command`, {
        method: 'POST',
        body: { command },
      });
      setFeedback(`Sent command: /${command}`);
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div className="space-y-4">
      <div className="card p-5 space-y-3">
        <div className="font-semibold text-sm text-claude-text flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-claude-accent" />
          Quick Player Action
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            className="input flex-1 min-w-[200px]"
            value={targetName}
            onChange={(e) => setTargetName(e.target.value)}
            placeholder="Minecraft username (e.g. Steve)"
            disabled={!isRunning}
          />
          <button
            disabled={!isRunning || !targetName.trim()}
            onClick={() => runCmd(`op ${targetName.trim()}`)}
            className="btn-secondary text-xs"
          >
            <Shield className="w-3.5 h-3.5 text-claude-accent" />
            OP
          </button>
          <button
            disabled={!isRunning || !targetName.trim()}
            onClick={() => runCmd(`deop ${targetName.trim()}`)}
            className="btn-secondary text-xs"
          >
            De-OP
          </button>
          <button
            disabled={!isRunning || !targetName.trim()}
            onClick={() => runCmd(`whitelist add ${targetName.trim()}`)}
            className="btn-secondary text-xs"
          >
            Whitelist
          </button>
          <button
            disabled={!isRunning || !targetName.trim()}
            onClick={() => runCmd(`kick ${targetName.trim()}`)}
            className="btn-secondary text-xs"
          >
            <UserX className="w-3.5 h-3.5 text-amber-500" />
            Kick
          </button>
          <button
            disabled={!isRunning || !targetName.trim()}
            onClick={() => runCmd(`ban ${targetName.trim()}`)}
            className="btn-danger text-xs"
          >
            <Ban className="w-3.5 h-3.5" />
            Ban
          </button>
        </div>
        {feedback && <div className="text-xs text-claude-accent">{feedback}</div>}
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-claude-border flex items-center justify-between">
          <span className="font-semibold text-sm text-claude-text flex items-center gap-2">
            <Users className="w-4 h-4 text-claude-accent" />
            Online Players ({players.length})
          </span>
        </div>
        {!isRunning ? (
          <div className="p-10 text-center text-sm text-claude-faint">
            Server is offline. Start the server to see online players.
          </div>
        ) : players.length === 0 ? (
          <div className="p-10 text-center text-sm text-claude-faint">
            No players currently online.
          </div>
        ) : (
          <div className="divide-y divide-claude-border">
            {players.map((p) => (
              <div key={p} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={`https://mc-heads.net/avatar/${encodeURIComponent(p)}/32`}
                    alt=""
                    className="w-8 h-8 rounded-lg bg-claude-elevated"
                  />
                  <span className="font-medium text-sm text-claude-text">{p}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button onClick={() => runCmd(`op ${p}`)} className="btn-secondary text-xs py-1">
                    OP
                  </button>
                  <button onClick={() => runCmd(`kick ${p}`)} className="btn-secondary text-xs py-1">
                    Kick
                  </button>
                  <button onClick={() => runCmd(`ban ${p}`)} className="btn-danger text-xs py-1">
                    Ban
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
