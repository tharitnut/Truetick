import { and, eq } from 'drizzle-orm';
import type { StockDetailPayload } from '@/components/stocks/stock-detail-client';
import { getDb, schema } from '@/server/db/client';
import {
  formatInTimeZone,
  getMarketSession,
  getMarketTimeZone,
  getNextMarketOpen,
} from '@/server/lib/time';
import { getProviders } from '@/server/providers/registry';
import { getAnalysisForSymbol } from './analysis';
import { getDailyHistory, type HistoryRange } from './history';
import { getNewsForSymbol } from './news';
import { getQuoteForSymbol } from './quotes';

export async function getStockDetail(
  userId: string,
  rawMarket: string,
  rawTicker: string,
  range: HistoryRange = '3M',
  options: { forceRefresh?: boolean } = {}
): Promise<StockDetailPayload | null> {
  const market = rawMarket.toUpperCase();
  const ticker = decodeURIComponent(rawTicker).trim().toUpperCase();

  if (market !== 'US' || !ticker) {
    return null;
  }

  const db = getDb();
  let [symbolRow] = await db
    .select()
    .from(schema.symbols)
    .where(and(eq(schema.symbols.market, 'US'), eq(schema.symbols.ticker, ticker)))
    .limit(1);

  if (!symbolRow) {
    const matches = await getProviders('US').search.search(ticker, 'US').catch(() => []);
    const match = matches.find((m) => m.ticker.toUpperCase() === ticker);
    if (!match) {
      return null;
    }

    const [inserted] = await db
      .insert(schema.symbols)
      .values({
        market: match.market,
        ticker: match.ticker,
        name: match.name,
        exchange: match.exchange,
        currency: match.currency,
        providerSymbol: match.providerSymbol,
      })
      .onConflictDoNothing()
      .returning();

    if (inserted) {
      symbolRow = inserted;
    } else {
      const [refetched] = await db
        .select()
        .from(schema.symbols)
        .where(and(eq(schema.symbols.market, 'US'), eq(schema.symbols.ticker, ticker)))
        .limit(1);
      symbolRow = refetched;
    }
  }

  if (!symbolRow) {
    return null;
  }

  const [followRow] = await db
    .select({ symbolId: schema.watchlistItems.symbolId })
    .from(schema.watchlistItems)
    .where(
      and(
        eq(schema.watchlistItems.userId, userId),
        eq(schema.watchlistItems.symbolId, symbolRow.id)
      )
    )
    .limit(1);

  const [quoteSettled, historySettled, newsSettled] = await Promise.allSettled([
    getQuoteForSymbol(
      { id: symbolRow.id, market: symbolRow.market, ticker: symbolRow.ticker },
      options
    ),
    getDailyHistory(
      { id: symbolRow.id, market: symbolRow.market, ticker: symbolRow.ticker },
      range,
      options
    ),
    getNewsForSymbol(
      { id: symbolRow.id, market: symbolRow.market, ticker: symbolRow.ticker },
      options
    ),
  ]);

  const analysis = await getAnalysisForSymbol({
    id: symbolRow.id,
    market: symbolRow.market,
    ticker: symbolRow.ticker,
    currency: symbolRow.currency,
  });

  const marketSession = getMarketSession('US');
  const nextOpen =
    marketSession === 'open'
      ? null
      : formatInTimeZone(getNextMarketOpen('US'), getMarketTimeZone('US'));

  return {
    symbol: symbolRow,
    isFollowed: Boolean(followRow),
    quote: quoteSettled.status === 'fulfilled' ? quoteSettled.value : null,
    quoteError:
      quoteSettled.status === 'rejected'
        ? quoteSettled.reason instanceof Error
          ? quoteSettled.reason.message
          : 'Could not load quote'
        : null,
    history: historySettled.status === 'fulfilled' ? historySettled.value : null,
    historyError:
      historySettled.status === 'rejected'
        ? historySettled.reason instanceof Error
          ? historySettled.reason.message
          : 'Could not load chart history'
        : null,
    news:
      newsSettled.status === 'fulfilled'
        ? newsSettled.value
        : { items: [], sourceStatuses: [] },
    analysis,
    marketStatus: {
      session: marketSession,
      nextOpenLabel: nextOpen,
    },
  };
}
