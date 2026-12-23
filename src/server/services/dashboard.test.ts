import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockWatchlist, mockAlerts, mockNews, mockCandleRows } = vi.hoisted(() => ({
  mockWatchlist: vi.fn(),
  mockAlerts: vi.fn(),
  mockNews: vi.fn(),
  mockCandleRows: vi.fn(),
}));

vi.mock('./watchlist', () => ({
  listWatchlist: mockWatchlist,
}));

vi.mock('./alerts', () => ({
  listAlertsForUser: mockAlerts,
}));

vi.mock('./news', () => ({
  getWatchlistNewsFeed: mockNews,
}));

vi.mock('@/server/lib/env', () => ({
  isMockProvidersEnabled: () => false,
}));

vi.mock('@/server/db/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/server/db/client')>();
  return {
    ...actual,
    getDb: () => ({
      select: () => ({
        from: () => ({
          where: () => ({
            orderBy: mockCandleRows,
          }),
        }),
      }),
    }),
  };
});

import { getDashboardData } from './dashboard';

describe('dashboard service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAlerts.mockResolvedValue([]);
    mockNews.mockResolvedValue({ items: [], sourceStatuses: [] });
  });

  it('sorts movers by absolute changePct descending and filters out mock candles in live mode', async () => {
    mockWatchlist.mockResolvedValueOnce([
      {
        symbolId: 1,
        market: 'US',
        ticker: 'AAPL',
        name: 'Apple',
        exchange: 'NASDAQ',
        currency: 'USD',
        note: null,
        addedAt: '2026-12-20T00:00:00Z',
        quote: {
          market: 'US',
          ticker: 'AAPL',
          price: '200.00',
          change: '1.00',
          changePct: '0.50',
          currency: 'USD',
          asOf: '2026-12-20T00:00:00Z',
          delayMinutes: 0,
          session: 'closed',
          source: 'finnhub',
          fetchedAt: '2026-12-20T00:00:00Z',
          stale: false,
        },
      },
      {
        symbolId: 2,
        market: 'US',
        ticker: 'NVDA',
        name: 'NVIDIA',
        exchange: 'NASDAQ',
        currency: 'USD',
        note: null,
        addedAt: '2026-12-20T00:00:00Z',
        quote: {
          market: 'US',
          ticker: 'NVDA',
          price: '140.00',
          change: '-5.00',
          changePct: '-3.45',
          currency: 'USD',
          asOf: '2026-12-20T00:00:00Z',
          delayMinutes: 0,
          session: 'closed',
          source: 'finnhub',
          fetchedAt: '2026-12-20T00:00:00Z',
          stale: false,
        },
      },
    ]);

    mockCandleRows.mockResolvedValueOnce([
      { symbolId: 2, date: '2026-12-18', close: '140.00', source: 'twelvedata' },
      { symbolId: 2, date: '2026-12-19', close: '999.00', source: 'mock-provider' },
    ]);

    const data = await getDashboardData('user-1');
    expect(data.movers.map((m) => m.ticker)).toEqual(['NVDA', 'AAPL']);
    expect(data.movers[0]?.sparkline).toEqual([{ date: '2026-12-18', close: 140 }]);
  });
});
