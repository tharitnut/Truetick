import { and, asc, gte, inArray } from 'drizzle-orm';
import { getDb, schema } from '@/server/db/client';
import { isMockProvidersEnabled } from '@/server/lib/env';
import {
  getLastMarketClose,
  getMarketSession,
  getNextMarketClose,
  getNextMarketOpen,
  type MarketSession,
} from '@/server/lib/time';
import { listAlertsForUser, type AlertView } from './alerts';
import { getWatchlistNewsFeed, type NewsItemView, type SourceStatusView } from './news';
import { listWatchlist, type WatchlistEntry } from './watchlist';

export interface DashboardMover extends WatchlistEntry {
  sparkline: { date: string; close: number }[];
}

export interface DashboardData {
  marketStatus: {
    session: MarketSession;
    lastCloseIso: string | null;
    nextOpenIso: string | null;
    nextCloseIso: string | null;
  };
  movers: DashboardMover[];
  alerts: AlertView[];
  news: {
    items: NewsItemView[];
    sourceStatuses: SourceStatusView[];
  };
}

export async function getDashboardData(userId: string): Promise<DashboardData> {
  const [watchlist, alerts, newsFeed] = await Promise.all([
    listWatchlist(userId),
    listAlertsForUser(userId),
    getWatchlistNewsFeed(userId, { page: 1, pageSize: 10 }),
  ]);

  // Fetch last ~30 days of stored candles for mini sparklines
  const sparklineBySymbol = new Map<number, { date: string; close: number }[]>();
  if (watchlist.length > 0) {
    const db = getDb();
    const useMock = isMockProvidersEnabled();
    const start = new Date();
    start.setUTCDate(start.getUTCDate() - 45);
    const startStr = start.toISOString().slice(0, 10);

    const rows = await db
      .select({
        symbolId: schema.candlesDaily.symbolId,
        date: schema.candlesDaily.date,
        close: schema.candlesDaily.close,
        source: schema.candlesDaily.source,
      })
      .from(schema.candlesDaily)
      .where(
        and(
          inArray(
            schema.candlesDaily.symbolId,
            watchlist.map((w) => w.symbolId)
          ),
          gte(schema.candlesDaily.date, startStr)
        )
      )
      .orderBy(asc(schema.candlesDaily.date));

    for (const r of rows) {
      const matchesMode = useMock
        ? r.source === 'mock-provider'
        : r.source !== 'mock-provider';
      if (!matchesMode) continue;
      const list = sparklineBySymbol.get(r.symbolId) ?? [];
      list.push({ date: r.date, close: Number(r.close) });
      sparklineBySymbol.set(r.symbolId, list);
    }
  }

  // Sort movers by absolute day changePct descending (non-numeric/missing quotes last)
  const movers: DashboardMover[] = watchlist
    .map((entry) => ({
      ...entry,
      sparkline: (sparklineBySymbol.get(entry.symbolId) ?? []).slice(-20),
    }))
    .sort((a, b) => {
      const absA = a.quote ? Math.abs(Number(a.quote.changePct)) : -1;
      const absB = b.quote ? Math.abs(Number(b.quote.changePct)) : -1;
      return absB - absA;
    });

  const marketSession = getMarketSession('US');
  const now = new Date();

  return {
    marketStatus: {
      session: marketSession,
      lastCloseIso:
        marketSession === 'open' ? null : getLastMarketClose('US', now).toISOString(),
      nextOpenIso:
        marketSession === 'open' ? null : getNextMarketOpen('US', now).toISOString(),
      nextCloseIso:
        marketSession === 'open' ? getNextMarketClose('US', now).toISOString() : null,
    },
    movers,
    alerts,
    news: {
      items: newsFeed.items,
      sourceStatuses: newsFeed.sourceStatuses,
    },
  };
}
