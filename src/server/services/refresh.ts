import { createHash, timingSafeEqual } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { getDb, schema } from '@/server/db/client';
import { evaluateAlertsForSymbol } from './alerts';
import { getDailyHistory } from './history';
import { getNewsForSymbol } from './news';
import { getQuoteForSymbol } from './quotes';

const LEASE_KEY = 'global-refresh';
const LEASE_DURATION_MS = 4 * 60_000;

export interface RefreshSummary {
  skipped: boolean;
  reason?: string;
  symbolsTotal: number;
  symbolsProcessed: number;
  quotesRefreshed: number;
  candlesChecked: number;
  newsChecked: number;
  alertsTriggered: number;
  budgetExhausted: boolean;
  failures: { ticker: string; stage: 'quote' | 'candles' | 'news'; error: string }[];
  durationMs: number;
}

/**
 * Constant-time Bearer token check against CRON_SECRET.
 * Uses SHA-256 digests so buffer lengths never leak via timing.
 */
export function verifyCronSecret(
  authHeader: string | null,
  expectedSecret: string | undefined
): boolean {
  if (!authHeader || !expectedSecret || expectedSecret.trim().length === 0) {
    return false;
  }
  const prefix = 'Bearer ';
  if (!authHeader.startsWith(prefix)) {
    return false;
  }
  const provided = authHeader.slice(prefix.length).trim();
  if (!provided) {
    return false;
  }

  const a = createHash('sha256').update(provided).digest();
  const b = createHash('sha256').update(expectedSecret.trim()).digest();
  return timingSafeEqual(a, b);
}

async function acquireRefreshLease(): Promise<boolean> {
  const db = getDb();
  const now = new Date();
  const leaseUntil = new Date(now.getTime() + LEASE_DURATION_MS);

  const rows = await db
    .insert(schema.refreshRuns)
    .values({
      lockKey: LEASE_KEY,
      leaseUntil,
      startedAt: now,
      finishedAt: null,
      summary: null,
    })
    .onConflictDoUpdate({
      target: schema.refreshRuns.lockKey,
      set: {
        leaseUntil,
        startedAt: now,
        finishedAt: null,
      },
      where: sql`${schema.refreshRuns.leaseUntil} <= ${now}`,
    })
    .returning({ id: schema.refreshRuns.id });

  return rows.length > 0;
}

async function releaseRefreshLease(summary: RefreshSummary): Promise<void> {
  const db = getDb();
  const now = new Date();
  await db
    .update(schema.refreshRuns)
    .set({
      leaseUntil: now,
      finishedAt: now,
      summary: summary as unknown as Record<string, unknown>,
    })
    .where(eq(schema.refreshRuns.lockKey, LEASE_KEY));
}

export async function runScheduledRefresh(
  options: { timeBudgetMs?: number } = {}
): Promise<RefreshSummary> {
  const startedMs = Date.now();
  const timeBudgetMs = options.timeBudgetMs ?? 25_000;

  const acquired = await acquireRefreshLease();
  if (!acquired) {
    return {
      skipped: true,
      reason: 'Refresh already in progress',
      symbolsTotal: 0,
      symbolsProcessed: 0,
      quotesRefreshed: 0,
      candlesChecked: 0,
      newsChecked: 0,
      alertsTriggered: 0,
      budgetExhausted: false,
      failures: [],
      durationMs: Date.now() - startedMs,
    };
  }

  const summary: RefreshSummary = {
    skipped: false,
    symbolsTotal: 0,
    symbolsProcessed: 0,
    quotesRefreshed: 0,
    candlesChecked: 0,
    newsChecked: 0,
    alertsTriggered: 0,
    budgetExhausted: false,
    failures: [],
    durationMs: 0,
  };

  try {
    const db = getDb();
    const distinctSymbols = await db
      .selectDistinct({
        id: schema.symbols.id,
        market: schema.symbols.market,
        ticker: schema.symbols.ticker,
      })
      .from(schema.watchlistItems)
      .innerJoin(schema.symbols, eq(schema.watchlistItems.symbolId, schema.symbols.id));

    summary.symbolsTotal = distinctSymbols.length;

    for (const sym of distinctSymbols) {
      if (Date.now() - startedMs >= timeBudgetMs) {
        summary.budgetExhausted = true;
        break;
      }

      summary.symbolsProcessed += 1;

      try {
        const quote = await getQuoteForSymbol(sym);
        if (!quote.stale) {
          summary.quotesRefreshed += 1;
          summary.alertsTriggered += await evaluateAlertsForSymbol(sym.id, quote.price);
        }
      } catch (err) {
        summary.failures.push({
          ticker: sym.ticker,
          stage: 'quote',
          error: err instanceof Error ? err.message : 'Quote refresh failed',
        });
      }

      try {
        await getDailyHistory(sym, '1M');
        summary.candlesChecked += 1;
      } catch (err) {
        summary.failures.push({
          ticker: sym.ticker,
          stage: 'candles',
          error: err instanceof Error ? err.message : 'Candles refresh failed',
        });
      }

      try {
        await getNewsForSymbol(sym);
        summary.newsChecked += 1;
      } catch (err) {
        summary.failures.push({
          ticker: sym.ticker,
          stage: 'news',
          error: err instanceof Error ? err.message : 'News refresh failed',
        });
      }
    }

    summary.durationMs = Date.now() - startedMs;
    return summary;
  } finally {
    summary.durationMs = Date.now() - startedMs;
    await releaseRefreshLease(summary).catch(() => undefined);
  }
}
