import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { WatchlistNewsClient } from '@/components/news/watchlist-news-client';
import { getServerSession } from '@/server/auth/session';
import { getWatchlistNewsFeed } from '@/server/services/news';
import { listWatchlist } from '@/server/services/watchlist';

async function NewsFeedLoader() {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  const [watchlist, initialFeed] = await Promise.all([
    listWatchlist(session.user.id),
    getWatchlistNewsFeed(session.user.id, { page: 1, pageSize: 20 }),
  ]);

  return (
    <WatchlistNewsClient
      initialFeed={initialFeed}
      watchedTickers={watchlist.map((w) => w.ticker)}
    />
  );
}

export default function NewsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-400">Loading watchlist news...</p>}>
      <NewsFeedLoader />
    </Suspense>
  );
}
