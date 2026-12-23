import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockWatchlistRows,
  mockCachedQuotes,
  mockGetQuoteForSymbol,
  mockLimitQueue,
  mockInsertValues,
} = vi.hoisted(() => ({
  mockWatchlistRows: vi.fn(),
  mockCachedQuotes: vi.fn(),
  mockGetQuoteForSymbol: vi.fn(),
  mockLimitQueue: [] as unknown[][],
  mockInsertValues: vi.fn(),
}));

vi.mock('@/server/db/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/server/db/client')>();
  return {
    ...actual,
    getDb: () => ({
      select: (fields?: Record<string, unknown>) => ({
        from: (table: unknown) => {
          if (table === actual.schema.watchlistItems && fields && 'symbolId' in fields) {
            return {
              innerJoin: () => ({
                where: () => ({
                  orderBy: mockWatchlistRows,
                }),
              }),
            };
          }
          if (table === actual.schema.quotes) {
            return {
              where: mockCachedQuotes,
            };
          }
          return {
            where: () => {
              const next = mockLimitQueue.shift() ?? [];
              return Object.assign(Promise.resolve(next), {
                limit: () => Promise.resolve(next),
              });
            },
          };
        },
      }),
      insert: () => ({
        values: (vals: unknown) => {
          mockInsertValues(vals);
          return Promise.resolve(undefined);
        },
      }),
    }),
  };
});

vi.mock('./quotes', () => ({
  getQuoteForSymbol: mockGetQuoteForSymbol,
}));

vi.mock('@/server/providers/registry', () => ({
  getProviders: () => ({
    search: { search: vi.fn().mockResolvedValue([]) },
  }),
}));

import { MAX_WATCHLIST_SYMBOLS, WatchlistError, followSymbol, listWatchlist } from './watchlist';

describe('watchlist service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLimitQueue.length = 0;
  });

  it('batch-loads cached quotes and passes prefetchedQuote to getQuoteForSymbol', async () => {
    const addedAt = new Date('2026-12-20T10:00:00Z');
    const prefetched = {
      symbolId: 1,
      price: '248.13',
      change: '3.41',
      changePct: '1.39',
      currency: 'USD',
      asOf: addedAt,
      delayMinutes: 0,
      session: 'open',
      source: 'finnhub',
      fetchedAt: addedAt,
    };

    mockWatchlistRows.mockResolvedValueOnce([
      {
        symbolId: 1,
        market: 'US',
        ticker: 'AAPL',
        name: 'Apple Inc.',
        exchange: 'NASDAQ',
        currency: 'USD',
        note: null,
        addedAt,
      },
    ]);
    mockCachedQuotes.mockResolvedValueOnce([prefetched]);
    mockGetQuoteForSymbol.mockResolvedValueOnce({
      market: 'US',
      ticker: 'AAPL',
      price: '248.13',
      change: '3.41',
      changePct: '1.39',
      currency: 'USD',
      asOf: addedAt.toISOString(),
      delayMinutes: 0,
      session: 'open',
      source: 'finnhub',
      fetchedAt: addedAt.toISOString(),
      stale: false,
    });

    const result = await listWatchlist('user-1');
    expect(result).toHaveLength(1);
    expect(result[0]?.quote?.price).toBe('248.13');
    expect(mockCachedQuotes).toHaveBeenCalledTimes(1);
    expect(mockGetQuoteForSymbol).toHaveBeenCalledWith(
      { id: 1, market: 'US', ticker: 'AAPL' },
      { prefetchedQuote: prefetched }
    );
  });

  it('returns alreadyFollowed=true without inserting when already in watchlist', async () => {
    mockLimitQueue.push([{ id: 1, market: 'US', ticker: 'AAPL' }]);
    mockLimitQueue.push([{ userId: 'user-1', symbolId: 1 }]);

    const res = await followSymbol('user-1', { market: 'US', ticker: 'aapl' });
    expect(res).toEqual({ symbolId: 1, ticker: 'AAPL', alreadyFollowed: true });
    expect(mockInsertValues).not.toHaveBeenCalled();
  });

  it('rejects followSymbol with 422 when user reaches MAX_WATCHLIST_SYMBOLS', async () => {
    mockLimitQueue.push([{ id: 99, market: 'US', ticker: 'MSFT' }]);
    mockLimitQueue.push([]);
    mockLimitQueue.push([{ value: MAX_WATCHLIST_SYMBOLS }]);

    await expect(followSymbol('user-1', { market: 'US', ticker: 'MSFT' })).rejects.toMatchObject({
      name: WatchlistError.name,
      status: 422,
    });
    expect(mockInsertValues).not.toHaveBeenCalled();
  });
});
