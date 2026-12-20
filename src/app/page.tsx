import Link from 'next/link';
import { Suspense } from 'react';
import { en } from '@/lib/i18n/en';
import { getServerSession } from '@/server/auth/session';

async function HomeActions() {
  const session = await getServerSession();
  return session ? (
    <Link
      href="/watchlist"
      className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-4 py-2.5 text-sm font-medium text-slate-950 transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400"
    >
      {en.home.ctaWatchlist}
      <span aria-hidden="true">→</span>
    </Link>
  ) : (
    <Link
      href="/login"
      className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-4 py-2.5 text-sm font-medium text-slate-950 transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400"
    >
      {en.home.ctaSignIn}
      <span aria-hidden="true">→</span>
    </Link>
  );
}

export default function HomePage() {
  return (
    <div className="grid grid-cols-1 gap-8 py-8 lg:grid-cols-12 lg:items-center lg:gap-12">
      <section className="space-y-5 lg:col-span-7">
        <p className="inline-flex items-center gap-2 text-xs font-medium text-slate-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
          US equities · Verifiable market data
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-100 sm:text-4xl">
          {en.home.title}
        </h1>
        <p className="max-w-xl text-base leading-relaxed text-slate-400">{en.home.description}</p>
        <div className="pt-1">
          <Suspense
            fallback={
              <span className="inline-block h-10 w-36 rounded-lg bg-[#101319]" />
            }
          >
            <HomeActions />
          </Suspense>
        </div>
      </section>

      <section
        aria-label="Core principles"
        className="divide-y divide-white/[0.08] rounded-xl border border-white/[0.08] bg-[#101319] lg:col-span-5"
      >
        <div className="p-5 space-y-1">
          <h2 className="text-sm font-medium text-slate-100">Verbatim real-source news</h2>
          <p className="text-xs leading-relaxed text-slate-400">
            SEC EDGAR filings (Tier A) and company news (Tier B) shown word-for-word with original
            links. AI never rewrites headlines.
          </p>
        </div>

        <div className="p-5 space-y-1">
          <h2 className="text-sm font-medium text-slate-100">Full price provenance</h2>
          <p className="text-xs leading-relaxed text-slate-400">
            Every quote shows its exact as-of timestamp in your local timezone, currency, source
            name, and delay status.
          </p>
        </div>

        <div className="p-5 space-y-1">
          <h2 className="text-sm font-medium text-slate-100">Degrade, don&apos;t hide</h2>
          <p className="text-xs leading-relaxed text-slate-400">
            Database caching and rate limiting keep stored data visible with stale notices whenever
            a provider is unreachable.
          </p>
        </div>
      </section>
    </div>
  );
}
