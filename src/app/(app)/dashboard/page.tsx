import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { getServerSession } from '@/server/auth/session';

async function DashboardContent() {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold text-white">Dashboard</h1>
      <p className="text-sm text-slate-300">
        Top movers, watchlist news feed, and price alerts will be built here in Phase 6.
      </p>
      <Link
        href="/watchlist"
        className="inline-block rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
      >
        Go to Watchlist
      </Link>
    </section>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-400">Loading dashboard...</p>}>
      <DashboardContent />
    </Suspense>
  );
}
