import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { WatchlistClient } from '@/components/watchlist/watchlist-client';
import { en } from '@/lib/i18n/en';
import { getServerSession } from '@/server/auth/session';
import { listWatchlist } from '@/server/services/watchlist';

async function WatchlistContent() {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  const initialItems = await listWatchlist(session.user.id);
  return <WatchlistClient initialItems={initialItems} />;
}

export default function WatchlistPage() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-400">{en.watchlist.loading}</p>}>
      <WatchlistContent />
    </Suspense>
  );
}
