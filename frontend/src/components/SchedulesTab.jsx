import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Plus, Play, Trash2, Power, CheckCircle2 } from 'lucide-react';
import { api } from '../api.js';

const CRON_PRESETS = [
  { label: 'Daily at 4:00 AM', value: '0 4 * * *' },
  { label: 'Every 6 hours', value: '0 */6 * * *' },
  { label: 'Every 12 hours', value: '0 */12 * * *' },
  { label: 'Weekly (Sunday 4:00 AM)', value: '0 4 * * 0' },
  { label: 'Every 30 minutes', value: '*/30 * * * *' },
];

const ACTION_LABELS = {
  restart: 'Restart Server',
  command: 'Run Console Command',
  backup: 'Create Backup',
  stop: 'Stop Server',
  start: 'Start Server',
};

export default function SchedulesTab({ server }) {
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('Nightly Restart');
  const [cron, setCron] = useState('0 4 * * *');
  const [action, setAction] = useState('restart');
  const [payload, setPayload] = useState('');
  const [warnSeconds, setWarnSeconds] = useState(60);
  const [onlyWhenEmpty, setOnlyWhenEmpty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [runningId, setRunningId] = useState('');
  const [notice, setNotice] = useState('');

  const loadSchedules = useCallback(async () => {
    try {
      const data = await api(`/api/servers/${server.id}/schedules`);
      setSchedules(data.schedules || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [server.id]);

  useEffect(() => {
    loadSchedules();
  }, [loadSchedules]);

  async function handleCreate(e) {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    try {
      await api(`/api/servers/${server.id}/schedules`, {
        method: 'POST',
        body: {
          name,
          cron,
          action,
          payload: action === 'command' ? payload : '',
          warnSeconds: action === 'restart' || action === 'stop' ? Number(warnSeconds) || 0 : 0,
          onlyWhenEmpty,
          enabled: true,
        },
      });
      setNotice(`Scheduled task "${name}" created.`);
      setPayload('');
      await loadSchedules();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(task) {
    try {
      await api(`/api/servers/${server.id}/schedules/${task.id}`, {
        method: 'PUT',
        body: { enabled: !task.enabled },
      });
      await loadSchedules();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleRunNow(task) {
    setRunningId(task.id);
    setNotice('');
    try {
      const res = await api(`/api/servers/${server.id}/schedules/${task.id}/run`, {
        method: 'POST',
      });
      setNotice(
        res.result?.skipped
          ? `Task "${task.name}" skipped: ${res.result.reason}`
          : `Executed "${task.name}".`
      );
      await loadSchedules();
    } catch (err) {
      alert(err.message);
    } finally {
      setRunningId('');
    }
  }

  async function handleDelete(task) {
    if (!confirm(`Delete scheduled task "${task.name}"?`)) return;
    try {
      await api(`/api/servers/${server.id}/schedules/${task.id}`, {
        method: 'DELETE',
      });
      await loadSchedules();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div className="space-y-5">
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}

      <form onSubmit={handleCreate} className="card p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-medium heading-serif text-claude-text flex items-center gap-2">
              <Clock className="w-4 h-4 text-claude-accent" />
              New Scheduled Task
            </h3>
            <p className="text-xs text-claude-muted mt-0.5">
              Automate restarts with in-game countdowns, console commands, or backups on a cron schedule.
            </p>
          </div>
          <button type="submit" disabled={saving} className="btn-primary shrink-0">
            <Plus className="w-4 h-4" />
            {saving ? 'Adding...' : 'Add Task'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-claude-muted mb-1.5">Task Name</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Nightly Restart"
              required
            />
          </div>
          <div>
            <label className="block text-xs text-claude-muted mb-1.5">Action</label>
            <select
              className="input"
              value={action}
              onChange={(e) => setAction(e.target.value)}
            >
              {Object.entries(ACTION_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-claude-muted mb-1.5">Cron Schedule</label>
            <input
              className="input font-mono text-xs"
              value={cron}
              onChange={(e) => setCron(e.target.value)}
              placeholder="0 4 * * *"
              required
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CRON_PRESETS.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => setCron(p.value)}
              className={`px-2.5 py-1 rounded-lg text-[11px] border transition ${
                cron === p.value
                  ? 'bg-claude-accent/15 border-claude-accent text-claude-text'
                  : 'bg-claude-elevated/60 border-claude-border text-claude-muted hover:text-claude-text'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {action === 'command' && (
            <div className="md:col-span-2">
              <label className="block text-xs text-claude-muted mb-1.5">Console Command</label>
              <input
                className="input font-mono text-xs"
                value={payload}
                onChange={(e) => setPayload(e.target.value)}
                placeholder="e.g. say Remember to vote! or save-all"
                required
              />
            </div>
          )}

          {(action === 'restart' || action === 'stop') && (
            <div>
              <label className="block text-xs text-claude-muted mb-1.5">
                In-Game Countdown Warning (seconds, 0–300)
              </label>
              <input
                type="number"
                min={0}
                max={300}
                className="input"
                value={warnSeconds}
                onChange={(e) => setWarnSeconds(e.target.value)}
              />
            </div>
          )}
        </div>

        <label className="inline-flex items-center gap-2 text-sm text-claude-muted cursor-pointer">
          <input
            type="checkbox"
            checked={onlyWhenEmpty}
            onChange={(e) => setOnlyWhenEmpty(e.target.checked)}
            className="accent-claude-accent"
          />
          Only run when 0 players are online
        </label>
      </form>

      <div className="card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-claude-border flex items-center justify-between">
          <span className="font-semibold text-sm text-claude-text">
            Scheduled Tasks ({schedules.length})
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-claude-faint">Loading schedules...</div>
        ) : schedules.length === 0 ? (
          <div className="p-10 text-center text-sm text-claude-faint">
            No scheduled tasks yet. Create one above to automate restarts or commands.
          </div>
        ) : (
          <div className="divide-y divide-claude-border">
            {schedules.map((task) => (
              <div
                key={task.id}
                className="px-5 py-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-sm text-claude-text">{task.name}</span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-claude-elevated text-claude-muted">
                      {task.cron}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-md bg-claude-accent/15 text-claude-accent">
                      {ACTION_LABELS[task.action] || task.action}
                    </span>
                    {!task.enabled && (
                      <span className="text-[11px] px-2 py-0.5 rounded-md bg-claude-elevated text-claude-faint">
                        Paused
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-claude-faint flex flex-wrap items-center gap-2.5">
                    {task.action === 'command' && (
                      <span className="font-mono text-claude-muted">/{task.payload}</span>
                    )}
                    {task.warnSeconds > 0 && (
                      <span>{task.warnSeconds}s warning</span>
                    )}
                    {task.onlyWhenEmpty && <span>Empty server only</span>}
                    {task.lastRunAt && (
                      <span>
                        Last run: {new Date(task.lastRunAt).toLocaleString()} ({task.lastStatus || 'ok'})
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleToggle(task)}
                    className="btn-secondary text-xs py-1.5"
                    title={task.enabled ? 'Pause task' : 'Enable task'}
                  >
                    <Power className="w-3.5 h-3.5" />
                    {task.enabled ? 'Pause' : 'Enable'}
                  </button>
                  <button
                    onClick={() => handleRunNow(task)}
                    disabled={runningId === task.id}
                    className="btn-secondary text-xs py-1.5"
                  >
                    <Play className="w-3.5 h-3.5 text-claude-accent" />
                    {runningId === task.id ? 'Running...' : 'Run Now'}
                  </button>
                  <button
                    onClick={() => handleDelete(task)}
                    className="btn-danger text-xs py-1.5"
                    title="Delete task"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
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
