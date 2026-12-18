import { NextResponse } from 'next/server';
import { getServerSession } from '@/server/auth/session';
import {
  WatchlistError,
  followSymbol,
  listWatchlist,
} from '@/server/services/watchlist';

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const items = await listWatchlist(session.user.id);
  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  try {
    const result = await followSymbol(session.user.id, body);
    return NextResponse.json(result, { status: result.alreadyFollowed ? 200 : 201 });
  } catch (err) {
    if (err instanceof WatchlistError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
