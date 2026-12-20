import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockLeaseReturning,
  mockDistinctSymbols,
  mockGetQuote,
  mockGetHistory,
  mockGetNews,
  mockEvaluateAlerts,
} = vi.hoisted(() => ({
  mockLeaseReturning: vi.fn(),
  mockDistinctSymbols: vi.fn(),
  mockGetQuote: vi.fn(),
  mockGetHistory: vi.fn(),
  mockGetNews: vi.fn(),
  mockEvaluateAlerts: vi.fn(),
}));

vi.mock('@/server/lib/env', () => ({
  getEnv: () => ({ CRON_SECRET: 'super-secret-cron-token' }),
}));

vi.mock('@/server/db/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/server/db/client')>();
  return {
    ...actual,
    getDb: () => ({
      insert: () => ({
        values: () => ({
          onConflictDoUpdate: () => ({
            returning: mockLeaseReturning,
          }),
        }),
      }),
      update: () => ({
        set: () => ({
          where: vi.fn().mockResolvedValue(undefined),
        }),
      }),
      selectDistinct: () => ({
        from: () => ({
          innerJoin: mockDistinctSymbols,
        }),
      }),
    }),
  };
});

vi.mock('./quotes', () => ({
  getQuoteForSymbol: mockGetQuote,
}));
vi.mock('./history', () => ({
  getDailyHistory: mockGetHistory,
}));
vi.mock('./news', () => ({
  getNewsForSymbol: mockGetNews,
}));
vi.mock('./alerts', () => ({
  evaluateAlertsForSymbol: mockEvaluateAlerts,
}));

import { POST as refreshPost } from '@/app/api/refresh/route';
import { runScheduledRefresh, verifyCronSecret } from './refresh';

describe('scheduled refresh endpoint and lease lock', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requires valid Bearer CRON_SECRET and returns 401 otherwise', async () => {
    expect(verifyCronSecret(null, 'secret')).toBe(false);
    expect(verifyCronSecret('Bearer wrong', 'secret')).toBe(false);
    expect(verifyCronSecret('Basic secret', 'secret')).toBe(false);
    expect(verifyCronSecret('Bearer secret', 'secret')).toBe(true);

    const noAuth = await refreshPost(
      new Request('http://localhost/api/refresh', { method: 'POST' })
    );
    expect(noAuth.status).toBe(401);

    const badAuth = await refreshPost(
      new Request('http://localhost/api/refresh', {
        method: 'POST',
        headers: { Authorization: 'Bearer wrong-token' },
      })
    );
    expect(badAuth.status).toBe(401);
  });

  it('skips concurrent run when lease is already held', async () => {
    mockLeaseReturning.mockResolvedValueOnce([]);
    const summary = await runScheduledRefresh();
    expect(summary.skipped).toBe(true);
    expect(mockGetQuote).not.toHaveBeenCalled();
  });

  it('reports provider failures without aborting the run', async () => {
    mockLeaseReturning.mockResolvedValueOnce([{ id: 1 }]);
    mockDistinctSymbols.mockResolvedValueOnce([
      { id: 1, market: 'US', ticker: 'AAPL' },
      { id: 2, market: 'US', ticker: 'NVDA' },
    ]);

    mockGetQuote
      .mockRejectedValueOnce(new Error('Finnhub 429'))
      .mockResolvedValueOnce({ price: '140.00', stale: false });
    mockEvaluateAlerts.mockResolvedValue(1);
    mockGetHistory.mockResolvedValue({});
    mockGetNews.mockResolvedValue({});

    const summary = await runScheduledRefresh();
    expect(summary.skipped).toBe(false);
    expect(summary.symbolsProcessed).toBe(2);
    expect(summary.quotesRefreshed).toBe(1);
    expect(summary.alertsTriggered).toBe(1);
    expect(summary.failures).toEqual([
      { ticker: 'AAPL', stage: 'quote', error: 'Finnhub 429' },
    ]);
  });
});
