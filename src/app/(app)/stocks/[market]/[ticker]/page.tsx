import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { getServerSession } from '@/server/auth/session';

async function StockContent({
  params,
}: {
  params: Promise<{ market: string; ticker: string }>;
}) {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  const { market, ticker } = await params;
  if (market.toUpperCase() !== 'US') {
    notFound();
  }

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold text-white">
        {decodeURIComponent(ticker).toUpperCase()} ({market.toUpperCase()})
      </h1>
      <p className="text-sm text-slate-300">
        Full quote, chart, news, and analysis tabs will be added in Phases 3–5.
      </p>
      <Link href="/watchlist" className="text-sm text-emerald-400 hover:underline">
        ← Back to Watchlist
      </Link>
    </section>
  );
}

export default function StockPlaceholderPage({
  params,
}: {
  params: Promise<{ market: string; ticker: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-slate-400">Loading stock...</p>}>
      <StockContent params={params} />
    </Suspense>
  );
}
