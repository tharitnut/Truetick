import Link from 'next/link';
import { Suspense } from 'react';
import { en } from '@/lib/i18n/en';
import { getServerSession } from '@/server/auth/session';

async function HomeActions() {
  const session = await getServerSession();
  return session ? (
    <Link
      href="/watchlist"
      className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
    >
      {en.home.ctaWatchlist}
    </Link>
  ) : (
    <Link
      href="/login"
      className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
    >
      {en.home.ctaSignIn}
    </Link>
  );
}

export default function HomePage() {
  return (
    <section className="space-y-6">
      <div className="space-y-3">
        <h1 className="text-3xl font-bold tracking-tight text-white">{en.home.title}</h1>
        <p className="max-w-2xl text-base text-slate-300">{en.home.description}</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Suspense
          fallback={
            <span className="rounded-lg bg-slate-800 px-4 py-2 text-sm text-slate-400">
              Loading...
            </span>
          }
        >
          <HomeActions />
        </Suspense>
      </div>
    </section>
  );
}
