import { NextResponse } from 'next/server';
import { getServerSession } from '@/server/auth/session';
import {
  WatchlistError,
  unfollowSymbol,
  updateWatchlistNote,
} from '@/server/services/watchlist';

function parseSymbolId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) {
    return null;
  }
  const id = Number(raw);
  return Number.isSafeInteger(id) && id >= 1 && id <= 2_147_483_647 ? id : null;
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ symbolId: string }> }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { symbolId: rawId } = await context.params;
  const symbolId = parseSymbolId(rawId);
  if (symbolId === null) {
    return NextResponse.json({ error: 'Invalid symbolId' }, { status: 400 });
  }

  const deleted = await unfollowSymbol(session.user.id, symbolId);
  if (!deleted) {
    return NextResponse.json({ error: 'Watchlist item not found' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ symbolId: string }> }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { symbolId: rawId } = await context.params;
  const symbolId = parseSymbolId(rawId);
  if (symbolId === null) {
    return NextResponse.json({ error: 'Invalid symbolId' }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  try {
    const updated = await updateWatchlistNote(session.user.id, symbolId, body);
    if (!updated) {
      return NextResponse.json({ error: 'Watchlist item not found' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof WatchlistError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
