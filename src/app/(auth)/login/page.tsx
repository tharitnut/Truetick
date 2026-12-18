'use client';

import { useState } from 'react';
import { authClient } from '@/lib/auth-client';
import { en } from '@/lib/i18n/en';

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGitHubLogin() {
    setLoading(true);
    setError(null);
    try {
      const res = await authClient.signIn.social({
        provider: 'github',
        callbackURL: '/watchlist',
      });
      if (res?.error) {
        setError(res.error.message ?? en.auth.errorGeneric);
        setLoading(false);
      }
    } catch {
      setError(en.auth.errorGeneric);
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md rounded-xl border border-slate-800 bg-slate-900/70 p-8 space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-white">{en.auth.title}</h1>
        <p className="text-sm text-slate-300">{en.auth.subtitle}</p>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-red-500/40 bg-red-950/50 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={handleGitHubLogin}
        disabled={loading}
        className="w-full rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-slate-200 disabled:opacity-50"
      >
        {loading ? en.auth.signingIn : en.auth.githubButton}
      </button>
    </div>
  );
}
