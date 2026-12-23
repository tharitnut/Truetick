import { and, count, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from '@/server/db/client';
import { getProviders } from '@/server/providers/registry';
import { getQuoteForSymbol, type QuoteResult } from './quotes';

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
  quote: QuoteResult | null;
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
    })
    .from(schema.watchlistItems)
    .innerJoin(schema.symbols, eq(schema.watchlistItems.symbolId, schema.symbols.id))
    .where(eq(schema.watchlistItems.userId, userId))
    .orderBy(desc(schema.watchlistItems.addedAt));

  if (rows.length === 0) {
    return [];
  }

  // Batch-load cached quotes in a single query to avoid N+1 DB round-trips
  const cachedRows = await db
    .select()
    .from(schema.quotes)
    .where(
      inArray(
        schema.quotes.symbolId,
        rows.map((r) => r.symbolId)
      )
    );
  const cachedBySymbolId = new Map(cachedRows.map((q) => [q.symbolId, q]));

  // Process in small batches of 4 so stale/missing quotes do not burst provider limits
  const entries: WatchlistEntry[] = [];
  const BATCH_SIZE = 4;
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const chunk = rows.slice(i, i + BATCH_SIZE);
    const chunkEntries = await Promise.all(
      chunk.map(async (row) => {
        let quote: QuoteResult | null = null;
        try {
          quote = await getQuoteForSymbol(
            {
              id: row.symbolId,
              market: row.market,
              ticker: row.ticker,
            },
            { prefetchedQuote: cachedBySymbolId.get(row.symbolId) ?? null }
          );
        } catch (err) {
          console.error('[watchlist] failed to load quote', {
            market: row.market,
            ticker: row.ticker,
            error: err instanceof Error ? err.message : String(err),
          });
          quote = null;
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
    entries.push(...chunkEntries);
  }

  return entries;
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
  // shortcut: neon-http is stateless without interactive transactions; double-click races are mitigated by client disabled state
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
