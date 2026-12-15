import React, { useState } from 'react';
import { Lock, User, LogIn, ShieldCheck, Activity, AlertCircle } from 'lucide-react';
import { apiFetch } from '../utils/api.js';

export default function SignInScreen({ labName, onSignedIn }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('Please enter both Username and Password.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch('/auth/login', {
        method: 'POST',
        body: { username: username.trim(), password }
      });
      onSignedIn(res.user);
    } catch (err) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-sky-950 flex items-center justify-center p-4 select-none">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-slate-900 px-6 py-5 text-white flex items-center gap-3 border-b border-slate-800">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-500 to-teal-500 flex items-center justify-center shadow-lg shrink-0">
            <Activity className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="text-xs font-bold tracking-widest text-sky-400 uppercase">Lifelong LIMS — Staff Sign In</div>
            <h1 className="text-base font-extrabold text-white leading-tight mt-0.5">
              {labName || 'Lifelong Clinical Laboratory'}
            </h1>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="text-xs text-slate-600 flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0" />
            <span>Sign in with your Admin, Technician, or Reception staff credentials.</span>
          </div>

          {error && (
            <div
              data-testid="signin-error"
              className="flex items-center gap-2 bg-rose-50 border border-rose-300 text-rose-700 rounded-lg px-3 py-2 text-xs font-semibold"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Staff Username</label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                autoFocus
                data-testid="signin-username-input"
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder="e.g. ANKIT or TECH1"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg font-semibold uppercase focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="password"
                data-testid="signin-password-input"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            data-testid="signin-submit-btn"
            className="w-full py-2.5 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white rounded-lg text-sm font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer transition"
          >
            <LogIn className="w-4 h-4" />
            <span>{loading ? 'Signing In...' : 'Sign In to LIMS'}</span>
          </button>

          <div className="text-[11px] text-center text-slate-400 pt-1">
            Default Admin: <span className="font-mono font-bold text-slate-600">ANKIT</span> / <span className="font-mono font-bold text-slate-600">admin123</span> (Change anytime in Master &gt; User Master)
          </div>
        </form>
      </div>
    </div>
  );
}
