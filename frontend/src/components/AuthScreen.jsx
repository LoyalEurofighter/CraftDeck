import React, { useState } from 'react';
import { Sparkles, Lock, User, ArrowRight, ShieldCheck } from 'lucide-react';
import { api, setToken } from '../api.js';

export default function AuthScreen({ needsSetup, panelName, onAuthenticated }) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (needsSetup && password !== confirm) {
      setError('Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      const endpoint = needsSetup ? '/api/auth/setup' : '/api/auth/login';
      const data = await api(endpoint, {
        method: 'POST',
        body: { username, password },
      });
      setToken(data.token);
      onAuthenticated(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-claude-bg">
      <div className="w-full max-w-md card p-9 shadow-xl shadow-black/5">
        <div className="text-center mb-7">
          <div className="w-12 h-12 rounded-2xl bg-claude-accent/15 text-claude-accent flex items-center justify-center mx-auto mb-4">
            <Sparkles className="w-6 h-6" />
          </div>
          <h1 className="text-3xl font-medium heading-serif text-claude-text">
            {panelName || 'CraftDeck'}
          </h1>
          <p className="text-sm text-claude-muted mt-1.5">
            {needsSetup
              ? 'Create your administrator account to get started'
              : 'Welcome back — sign in to manage your worlds'}
          </p>
        </div>

        {needsSetup && (
          <div className="mb-5 p-3.5 rounded-xl bg-claude-accent/10 border border-claude-accent/25 text-claude-text text-xs flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-claude-accent" />
            <span>
              All Minecraft servers and backups are stored cleanly in your home folder — never in /root.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-claude-muted mb-1.5">Username</label>
            <div className="relative">
              <User className="w-4 h-4 text-claude-faint absolute left-3.5 top-2.5" />
              <input
                className="input pl-10"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                required
                autoFocus
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-claude-muted mb-1.5">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-claude-faint absolute left-3.5 top-2.5" />
              <input
                type="password"
                className="input pl-10"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
              />
            </div>
          </div>

          {needsSetup && (
            <div>
              <label className="block text-xs font-medium text-claude-muted mb-1.5">
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-claude-faint absolute left-3.5 top-2.5" />
                <input
                  type="password"
                  className="input pl-10"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={6}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-500 text-xs">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="btn-primary w-full py-2.5 mt-2">
            {loading
              ? 'Please wait...'
              : needsSetup
              ? 'Create Admin Account'
              : 'Continue'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
