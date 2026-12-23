import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/server/db/client';
import { isMockProvidersEnabled } from '@/server/lib/env';
import { dedupeInFlight } from '@/server/lib/rate-limit';
import { getMarketSession, type Market, type MarketSession } from '@/server/lib/time';
import { getProviders } from '@/server/providers/registry';
import { ProviderError, type NormalizedQuote } from '@/server/providers/types';

export interface QuoteResult extends NormalizedQuote {
  fetchedAt: string;
  stale: boolean;
  error?: string;
}

export function getQuoteCacheTtlMs(session: MarketSession): number {
  switch (session) {
    case 'open':
      return 30_000; // 30 seconds while market is open
    case 'pre':
    case 'post':
      return 2 * 60_000; // 2 minutes during extended hours
    case 'closed':
      return 15 * 60_000; // 15 minutes when market is closed
  }
}

export function isQuoteCacheFresh(
  fetchedAt: Date,
  session: MarketSession,
  now: Date = new Date()
): boolean {
  return now.getTime() - fetchedAt.getTime() < getQuoteCacheTtlMs(session);
}

export async function getQuoteForSymbol(
  symbol: { id: number; market: Market; ticker: string },
  options: {
    forceRefresh?: boolean;
    prefetchedQuote?: typeof schema.quotes.$inferSelect | null;
  } = {}
): Promise<QuoteResult> {
  const db = getDb();
  const useMock = isMockProvidersEnabled();
  const currentSession = getMarketSession(symbol.market);

  let cached: typeof schema.quotes.$inferSelect | undefined;
  if (options.prefetchedQuote !== undefined) {
    cached = options.prefetchedQuote ?? undefined;
  } else {
    const [row] = await db
      .select()
      .from(schema.quotes)
      .where(eq(schema.quotes.symbolId, symbol.id))
      .limit(1);
    cached = row;
  }

  const cachedMatchesMode =
    cached && (useMock ? cached.source === 'mock-provider' : cached.source !== 'mock-provider');

  if (
    cached &&
    cachedMatchesMode &&
    !options.forceRefresh &&
    isQuoteCacheFresh(cached.fetchedAt, currentSession)
  ) {
    return {
      market: symbol.market,
      ticker: symbol.ticker,
      price: cached.price,
      change: cached.change,
      changePct: cached.changePct,
      currency: cached.currency,
      asOf: cached.asOf.toISOString(),
      delayMinutes: cached.delayMinutes,
      session: cached.session,
      source: cached.source,
      fetchedAt: cached.fetchedAt.toISOString(),
      stale: false,
    };
  }

  try {
    const fresh = await dedupeInFlight(`quote:${symbol.market}:${symbol.ticker}`, async () => {
      const quote = await getProviders(symbol.market).quotes.getQuote(symbol.ticker, symbol.market);
      const now = new Date();

      await db
        .insert(schema.quotes)
        .values({
          symbolId: symbol.id,
          price: quote.price,
          change: quote.change,
          changePct: quote.changePct,
          currency: quote.currency,
          asOf: new Date(quote.asOf),
          delayMinutes: quote.delayMinutes,
          session: quote.session,
          source: quote.source,
          fetchedAt: now,
        })
        .onConflictDoUpdate({
          target: schema.quotes.symbolId,
          set: {
            price: quote.price,
            change: quote.change,
            changePct: quote.changePct,
            currency: quote.currency,
            asOf: new Date(quote.asOf),
            delayMinutes: quote.delayMinutes,
            session: quote.session,
            source: quote.source,
            fetchedAt: now,
          },
        });

      return {
        ...quote,
        fetchedAt: now.toISOString(),
        stale: false,
      };
    });

    return fresh;
  } catch (err) {
    if (cached && cachedMatchesMode) {
      const message =
        err instanceof ProviderError ? err.message : 'Could not refresh quote from provider';
      return {
        market: symbol.market,
        ticker: symbol.ticker,
        price: cached.price,
        change: cached.change,
        changePct: cached.changePct,
        currency: cached.currency,
        asOf: cached.asOf.toISOString(),
        delayMinutes: cached.delayMinutes,
        session: cached.session,
        source: cached.source,
        fetchedAt: cached.fetchedAt.toISOString(),
        stale: true,
        error: message,
      };
    }

    throw err;
  }
}
