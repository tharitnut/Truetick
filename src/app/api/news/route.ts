import { NextResponse } from 'next/server';
import { getServerSession } from '@/server/auth/session';
import { getWatchlistNewsFeed } from '@/server/services/news';

export async function GET(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const ticker = searchParams.get('symbol') ?? undefined;
  const rawTier = searchParams.get('tier');
  const tier = rawTier === 'A' || rawTier === 'B' ? rawTier : undefined;
  const source = searchParams.get('source') ?? undefined;
  const fromDate = searchParams.get('from') ?? undefined;
  const toDate = searchParams.get('to') ?? undefined;
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);

  const feed = await getWatchlistNewsFeed(session.user.id, {
    ticker,
    tier,
    source,
    fromDate,
    toDate,
    page,
    pageSize: 20,
  });

  return NextResponse.json(feed);
}
