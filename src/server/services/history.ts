import { and, asc, eq, gte, sql } from 'drizzle-orm';
import { getDb, schema } from '@/server/db/client';
import { isMockProvidersEnabled } from '@/server/lib/env';
import { compareMoney } from '@/server/lib/money';
import { dedupeInFlight } from '@/server/lib/rate-limit';
import {
  getExchangeLocalParts,
  getMarketTimeZone,
  isMarketTradingDay,
  type Market,
} from '@/server/lib/time';
import { getProviders } from '@/server/providers/registry';
import { ProviderError, type NormalizedCandle } from '@/server/providers/types';

export type HistoryRange = '1M' | '3M' | '6M' | '1Y';

export interface HistoryResult {
  candles: NormalizedCandle[];
  high52w: string | null;
  low52w: string | null;
  latestVolume: number | null;
  adjusted: boolean;
  source: string;
  stale: boolean;
  error?: string;
}

const RANGE_DAYS: Record<HistoryRange, number> = {
  '1M': 31,
  '3M': 92,
  '6M': 184,
  '1Y': 366,
};

export function getRangeStartDate(range: HistoryRange, now: Date = new Date()): string {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() - RANGE_DAYS[range]);
  return d.toISOString().slice(0, 10);
}

export function shouldRefreshDailyCandles(
  rows: { date: string; source: string }[],
  market: Market,
  useMock: boolean,
  forceRefresh: boolean,
  now: Date = new Date()
): boolean {
  if (forceRefresh || rows.length === 0) {
    return true;
  }

  const latest = rows[rows.length - 1];
  const matchesMode = useMock
    ? latest.source === 'mock-provider'
    : latest.source !== 'mock-provider';
  if (!matchesMode) {
    return true;
  }

  const local = getExchangeLocalParts(now, getMarketTimeZone(market));
  const latestDate = new Date(`${latest.date}T00:00:00Z`);
  const todayDate = new Date(`${local.dateStr}T00:00:00Z`);
  const diffDays = Math.floor((todayDate.getTime() - latestDate.getTime()) / 86_400_000);

  // Only refresh after 16:30 ET on an actual trading day (not holidays)
  if (isMarketTradingDay(market, now) && local.minutesOfDay >= 16 * 60 + 30) {
    return latest.date < local.dateStr;
  }

  // Allow up to 4 calendar days gap (e.g. Thu -> Mon over a 3-day holiday weekend)
  return diffDays >= 5;
}

export async function getDailyHistory(
  symbol: { id: number; market: Market; ticker: string },
  range: HistoryRange = '3M',
  options: { forceRefresh?: boolean } = {}
): Promise<HistoryResult> {
  const db = getDb();
  const useMock = isMockProvidersEnabled();
  const start1Y = getRangeStartDate('1Y');
  const todayStr = new Date().toISOString().slice(0, 10);

  let storedRows = await db
    .select()
    .from(schema.candlesDaily)
    .where(and(eq(schema.candlesDaily.symbolId, symbol.id), gte(schema.candlesDaily.date, start1Y)))
    .orderBy(asc(schema.candlesDaily.date));

  storedRows = storedRows.filter((r) =>
    useMock ? r.source === 'mock-provider' : r.source !== 'mock-provider'
  );

  let stale = false;
  let error: string | undefined;

  if (shouldRefreshDailyCandles(storedRows, symbol.market, useMock, Boolean(options.forceRefresh))) {
    try {
      await dedupeInFlight(`history:${symbol.market}:${symbol.ticker}`, async () => {
        const fetched = await getProviders(symbol.market).history.getDaily(
          symbol.ticker,
          start1Y,
          todayStr,
          symbol.market
        );

        if (fetched.length > 0) {
          await db
            .insert(schema.candlesDaily)
            .values(
              fetched.map((c) => ({
                symbolId: symbol.id,
                date: c.date,
                open: c.open,
                high: c.high,
                low: c.low,
                close: c.close,
                volume: c.volume,
                adjusted: c.adjusted,
                source: c.source,
              }))
            )
            .onConflictDoUpdate({
              target: [schema.candlesDaily.symbolId, schema.candlesDaily.date],
              set: {
                open: sql`excluded.open`,
                high: sql`excluded.high`,
                low: sql`excluded.low`,
                close: sql`excluded.close`,
                volume: sql`excluded.volume`,
                adjusted: sql`excluded.adjusted`,
                source: sql`excluded.source`,
              },
            });
        }
      });

      storedRows = await db
        .select()
        .from(schema.candlesDaily)
        .where(
          and(eq(schema.candlesDaily.symbolId, symbol.id), gte(schema.candlesDaily.date, start1Y))
        )
        .orderBy(asc(schema.candlesDaily.date));

      storedRows = storedRows.filter((r) =>
        useMock ? r.source === 'mock-provider' : r.source !== 'mock-provider'
      );
    } catch (err) {
      if (storedRows.length === 0) {
        throw err;
      }
      stale = true;
      error =
        err instanceof ProviderError ? err.message : 'Could not refresh historical prices';
    }
  }

  let high52w: string | null = null;
  let low52w: string | null = null;
  for (const row of storedRows) {
    if (high52w === null || compareMoney(row.high, high52w) > 0) {
      high52w = row.high;
    }
    if (low52w === null || compareMoney(row.low, low52w) < 0) {
      low52w = row.low;
    }
  }

  const rangeStart = getRangeStartDate(range);
  const sliced = storedRows
    .filter((r) => r.date >= rangeStart)
    .map((r) => ({
      date: r.date,
      open: r.open,
      high: r.high,
      low: r.low,
      close: r.close,
      volume: r.volume,
      adjusted: r.adjusted,
      source: r.source,
    }));

  const latest = storedRows[storedRows.length - 1];

  return {
    candles: sliced,
    high52w,
    low52w,
    latestVolume: latest?.volume ?? null,
    adjusted: latest?.adjusted ?? false,
    source: latest?.source ?? (useMock ? 'mock-provider' : 'twelvedata'),
    stale,
    error,
  };
}
