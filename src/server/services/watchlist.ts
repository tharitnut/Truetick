import { and, count, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from '@/server/db/client';
import { isMockProvidersEnabled } from '@/server/lib/env';
import { getProviders } from '@/server/providers/registry';
import type { NormalizedQuote } from '@/server/providers/types';

export const MAX_WATCHLIST_SYMBOLS = 50;
export const MAX_NOTE_LENGTH = 500;

export const followInputSchema = z.object({
  market: z.literal('US').default('US'),
  ticker: z
    .string()
    .trim()
    .min(1, 'Ticker is required')
    .max(16)
    .transform((v) => v.toUpperCase()),
  note: z
    .string()
    .trim()
    .max(MAX_NOTE_LENGTH, `Note must be at most ${MAX_NOTE_LENGTH} characters`)
    .optional()
    .nullable(),
});

export const noteInputSchema = z.object({
  note: z
    .string()
    .trim()
    .max(MAX_NOTE_LENGTH, `Note must be at most ${MAX_NOTE_LENGTH} characters`)
    .nullable(),
});

export class WatchlistError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'WatchlistError';
    this.status = status;
  }
}

export interface WatchlistEntry {
  symbolId: number;
  market: 'US';
  ticker: string;
  name: string;
  exchange: string;
  currency: 'USD';
  note: string | null;
  addedAt: string;
  quote: NormalizedQuote | null;
}

export async function listWatchlist(userId: string): Promise<WatchlistEntry[]> {
  const db = getDb();
  const rows = await db
    .select({
      symbolId: schema.symbols.id,
      market: schema.symbols.market,
      ticker: schema.symbols.ticker,
      name: schema.symbols.name,
      exchange: schema.symbols.exchange,
      currency: schema.symbols.currency,
      note: schema.watchlistItems.note,
      addedAt: schema.watchlistItems.addedAt,
      quotePrice: schema.quotes.price,
      quoteChange: schema.quotes.change,
      quoteChangePct: schema.quotes.changePct,
      quoteCurrency: schema.quotes.currency,
      quoteAsOf: schema.quotes.asOf,
      quoteDelayMinutes: schema.quotes.delayMinutes,
      quoteSession: schema.quotes.session,
      quoteSource: schema.quotes.source,
    })
    .from(schema.watchlistItems)
    .innerJoin(schema.symbols, eq(schema.watchlistItems.symbolId, schema.symbols.id))
    .leftJoin(schema.quotes, eq(schema.symbols.id, schema.quotes.symbolId))
    .where(eq(schema.watchlistItems.userId, userId))
    .orderBy(desc(schema.watchlistItems.addedAt));

  const useMock = isMockProvidersEnabled();
  const mockQuotes = useMock ? getProviders('US').quotes : null;

  return Promise.all(
    rows.map(async (row) => {
      let quote: NormalizedQuote | null = null;
      if (row.quotePrice !== null && row.quoteAsOf !== null && row.quoteSession !== null) {
        quote = {
          market: row.market,
          ticker: row.ticker,
          price: row.quotePrice,
          change: row.quoteChange ?? '0',
          changePct: row.quoteChangePct ?? '0',
          currency: row.quoteCurrency ?? row.currency,
          asOf: row.quoteAsOf.toISOString(),
          delayMinutes: row.quoteDelayMinutes,
          session: row.quoteSession,
          source: row.quoteSource ?? 'database',
        };
      } else if (mockQuotes) {
        try {
          quote = await mockQuotes.getQuote(row.ticker, row.market);
        } catch {
          quote = null;
        }
      }

      return {
        symbolId: row.symbolId,
        market: row.market,
        ticker: row.ticker,
        name: row.name,
        exchange: row.exchange,
        currency: row.currency,
        note: row.note,
        addedAt: row.addedAt.toISOString(),
        quote,
      };
    })
  );
}

export async function followSymbol(
  userId: string,
  rawInput: unknown
): Promise<{ symbolId: number; ticker: string; alreadyFollowed: boolean }> {
  const parsed = followInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new WatchlistError(
      parsed.error.issues[0]?.message ?? 'Invalid follow request',
      400
    );
  }

  const { market, ticker, note } = parsed.data;
  const db = getDb();

  // 1. Find or upsert symbol metadata via SymbolSearchProvider
  let [existingSymbol] = await db
    .select()
    .from(schema.symbols)
    .where(and(eq(schema.symbols.market, market), eq(schema.symbols.ticker, ticker)))
    .limit(1);

  if (!existingSymbol) {
    const searchResults = await getProviders(market).search.search(ticker, market);
    const match = searchResults.find((r) => r.ticker.toUpperCase() === ticker);
    if (!match) {
      throw new WatchlistError(`Unknown symbol: ${ticker}`, 404);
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
      existingSymbol = inserted;
    } else {
      const [refetched] = await db
        .select()
        .from(schema.symbols)
        .where(and(eq(schema.symbols.market, market), eq(schema.symbols.ticker, ticker)))
        .limit(1);
      existingSymbol = refetched;
    }
  }

  if (!existingSymbol) {
    throw new WatchlistError(`Failed to resolve symbol: ${ticker}`, 500);
  }

  // 2. Idempotent check: if already followed, return without counting against limit
  const [existingItem] = await db
    .select()
    .from(schema.watchlistItems)
    .where(
      and(
        eq(schema.watchlistItems.userId, userId),
        eq(schema.watchlistItems.symbolId, existingSymbol.id)
      )
    )
    .limit(1);

  if (existingItem) {
    return {
      symbolId: existingSymbol.id,
      ticker: existingSymbol.ticker,
      alreadyFollowed: true,
    };
  }

  // 3. Enforce per-user limit (max 50 symbols)
  const [countRow] = await db
    .select({ value: count() })
    .from(schema.watchlistItems)
    .where(eq(schema.watchlistItems.userId, userId));

  if ((countRow?.value ?? 0) >= MAX_WATCHLIST_SYMBOLS) {
    throw new WatchlistError(
      `Watchlist limit reached (maximum ${MAX_WATCHLIST_SYMBOLS} symbols). Unfollow a symbol before adding another.`,
      422
    );
  }

  await db
    .insert(schema.watchlistItems)
    .values({
      userId,
      symbolId: existingSymbol.id,
      note: note && note.length > 0 ? note : null,
    })
    .onConflictDoNothing();

  return {
    symbolId: existingSymbol.id,
    ticker: existingSymbol.ticker,
    alreadyFollowed: false,
  };
}

export async function unfollowSymbol(userId: string, symbolId: number): Promise<boolean> {
  const db = getDb();
  const deleted = await db
    .delete(schema.watchlistItems)
    .where(
      and(eq(schema.watchlistItems.userId, userId), eq(schema.watchlistItems.symbolId, symbolId))
    )
    .returning({ symbolId: schema.watchlistItems.symbolId });

  return deleted.length > 0;
}

export async function updateWatchlistNote(
  userId: string,
  symbolId: number,
  rawInput: unknown
): Promise<boolean> {
  const parsed = noteInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new WatchlistError(
      parsed.error.issues[0]?.message ?? 'Invalid note',
      400
    );
  }

  const normalizedNote =
    parsed.data.note && parsed.data.note.length > 0 ? parsed.data.note : null;

  const db = getDb();
  const updated = await db
    .update(schema.watchlistItems)
    .set({ note: normalizedNote })
    .where(
      and(eq(schema.watchlistItems.userId, userId), eq(schema.watchlistItems.symbolId, symbolId))
    )
    .returning({ symbolId: schema.watchlistItems.symbolId });

  return updated.length > 0;
}
