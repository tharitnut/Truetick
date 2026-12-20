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
    <div className="mx-auto max-w-md py-12">
      <div className="rounded-xl border border-white/[0.08] bg-[#101319] p-6 space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-xl font-semibold tracking-tight text-slate-100">{en.auth.title}</h1>
          <p className="text-sm text-slate-400">{en.auth.subtitle}</p>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-rose-500/30 bg-rose-950/40 px-3.5 py-2.5 text-sm text-rose-200"
          >
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={handleGitHubLogin}
          disabled={loading}
          className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-lg bg-slate-100 px-4 py-2.5 text-sm font-medium text-slate-950 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
            <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
          </svg>
          {loading ? en.auth.signingIn : en.auth.githubButton}
        </button>
      </div>
    </div>
  );
}
