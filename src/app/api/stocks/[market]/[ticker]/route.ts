import { NextResponse } from 'next/server';
import { getServerSession } from '@/server/auth/session';
import type { HistoryRange } from '@/server/services/history';
import { getStockDetail } from '@/server/services/stocks';

const VALID_RANGES = new Set<HistoryRange>(['1M', '3M', '6M', '1Y']);

export async function GET(
  request: Request,
  context: { params: Promise<{ market: string; ticker: string }> }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { market, ticker } = await context.params;
  const { searchParams } = new URL(request.url);
  const rawRange = (searchParams.get('range') ?? '3M').toUpperCase() as HistoryRange;
  const range: HistoryRange = VALID_RANGES.has(rawRange) ? rawRange : '3M';
  const forceRefresh = searchParams.get('refresh') === '1';

  const detail = await getStockDetail(session.user.id, market, ticker, range, { forceRefresh });
  if (!detail) {
    return NextResponse.json({ error: 'Symbol not found' }, { status: 404 });
  }

  return NextResponse.json(detail);
}
