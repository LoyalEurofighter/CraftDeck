import React, { useEffect, useState } from 'react';
import { Save, CheckCircle2 } from 'lucide-react';
import { api } from '../api.js';

const FIELDS = [
  { key: 'motd', label: 'MOTD (Server Description)', type: 'text' },
  { key: 'server-port', label: 'Server Port', type: 'number' },
  { key: 'max-players', label: 'Max Players', type: 'number' },
  {
    key: 'gamemode',
    label: 'Default Gamemode',
    type: 'select',
    options: ['survival', 'creative', 'adventure', 'spectator'],
  },
  {
    key: 'difficulty',
    label: 'Difficulty',
    type: 'select',
    options: ['peaceful', 'easy', 'normal', 'hard'],
  },
  { key: 'view-distance', label: 'View Distance (Chunks)', type: 'number' },
  { key: 'simulation-distance', label: 'Simulation Distance', type: 'number' },
  { key: 'level-seed', label: 'World Seed', type: 'text' },
  { key: 'online-mode', label: 'Online Mode (Mojang Auth)', type: 'bool' },
  { key: 'pvp', label: 'Enable PvP', type: 'bool' },
  { key: 'white-list', label: 'Enable Whitelist', type: 'bool' },
  { key: 'allow-flight', label: 'Allow Flight', type: 'bool' },
  { key: 'enable-command-block', label: 'Enable Command Blocks', type: 'bool' },
  { key: 'hardcore', label: 'Hardcore Mode', type: 'bool' },
];

export default function PropertiesTab({ server }) {
  const [props, setProps] = useState({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api(`/api/servers/${server.id}/properties`)
      .then((d) => setProps(d.properties || {}))
      .catch(() => {});
  }, [server.id]);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    try {
      const res = await api(`/api/servers/${server.id}/properties`, {
        method: 'PUT',
        body: { properties: props },
      });
      setProps(res.properties || props);
      setSaved(true);
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="card p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-medium heading-serif text-claude-text">server.properties</h3>
          <p className="text-xs text-claude-muted">
            Restart the server after saving changes to apply them.
          </p>
        </div>
        <button type="submit" disabled={saving} className="btn-primary">
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Properties'}
        </button>
      </div>

      {saved && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          Properties saved! Restart the server for changes to take effect.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {FIELDS.map((f) => {
          const val = props[f.key] ?? '';
          if (f.type === 'bool') {
            return (
              <label
                key={f.key}
                className="flex items-center justify-between p-3.5 rounded-xl bg-claude-elevated border border-claude-border cursor-pointer"
              >
                <span className="text-sm text-claude-text">{f.label}</span>
                <input
                  type="checkbox"
                  checked={val === 'true'}
                  onChange={(e) =>
                    setProps({ ...props, [f.key]: e.target.checked ? 'true' : 'false' })
                  }
                  className="w-4 h-4 accent-claude-accent"
                />
              </label>
            );
          }
          return (
            <div key={f.key}>
              <label className="block text-xs font-medium text-claude-muted mb-1.5">
                {f.label}
              </label>
              {f.type === 'select' ? (
                <select
                  className="input"
                  value={val || f.options[0]}
                  onChange={(e) => setProps({ ...props, [f.key]: e.target.value })}
                >
                  {f.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={f.type}
                  className="input"
                  value={val}
                  onChange={(e) => setProps({ ...props, [f.key]: e.target.value })}
                />
              )}
            </div>
          );
        })}
      </div>
    </form>
  );
}
