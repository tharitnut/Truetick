import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProviderError } from '@/server/providers/types';

const { mockOrderBy, mockGetDaily } = vi.hoisted(() => ({
  mockOrderBy: vi.fn(),
  mockGetDaily: vi.fn(),
}));

vi.mock('@/server/db/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/server/db/client')>();
  return {
    ...actual,
    getDb: () => ({
      select: () => ({
        from: () => ({
          where: () => ({
            orderBy: mockOrderBy,
          }),
        }),
      }),
      insert: () => ({
        values: () => ({
          onConflictDoUpdate: vi.fn().mockResolvedValue(undefined),
        }),
      }),
    }),
  };
});

vi.mock('@/server/providers/registry', () => ({
  getProviders: () => ({
    history: {
      name: 'twelvedata',
      getDaily: mockGetDaily,
    },
  }),
}));

vi.mock('@/server/lib/env', () => ({
  isMockProvidersEnabled: () => false,
}));

import { getDailyHistory, shouldRefreshDailyCandles } from './history';

describe('history service refresh policy, 52w range, and stale fallback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not refresh on a weekday market holiday after close', () => {
    // 2026-07-03 is Friday Independence Day (observed) at 17:00 EDT (21:00 UTC)
    const holidayAfterClose = new Date('2026-07-03T21:00:00Z');
    const stored = [{ date: '2026-07-02', source: 'twelvedata' }];
    expect(shouldRefreshDailyCandles(stored, 'US', false, false, holidayAfterClose)).toBe(false);
  });

  it('does not refresh on Monday morning after a 3-day holiday weekend', () => {
    // 2026-07-06 Monday 10:00 EDT (14:00 UTC), latest candle is Thu 2026-07-02 (diffDays = 4)
    const mondayMorning = new Date('2026-07-06T14:00:00Z');
    const stored = [{ date: '2026-07-02', source: 'twelvedata' }];
    expect(shouldRefreshDailyCandles(stored, 'US', false, false, mondayMorning)).toBe(false);
  });

  it('computes 52w high/low with decimal comparison and falls back to stale on ProviderError', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const oldDate = '2026-01-02';
    mockOrderBy.mockResolvedValueOnce([
      {
        symbolId: 1,
        date: oldDate,
        open: '99.00',
        high: '105.50',
        low: '95.25',
        close: '102.00',
        volume: 1000,
        adjusted: true,
        source: 'twelvedata',
      },
      {
        symbolId: 1,
        date: today,
        open: '102.00',
        high: '110.00',
        low: '99.00',
        close: '108.00',
        volume: 2000,
        adjusted: true,
        source: 'twelvedata',
      },
    ]);
    mockGetDaily.mockRejectedValueOnce(
      new ProviderError('RATE_LIMITED', 'twelvedata', 'Rate limit exceeded', 429)
    );

    const result = await getDailyHistory(
      { id: 1, market: 'US', ticker: 'AAPL' },
      '1M',
      { forceRefresh: true }
    );

    expect(result.stale).toBe(true);
    expect(result.high52w).toBe('110.00');
    expect(result.low52w).toBe('95.25');
    expect(result.latestVolume).toBe(2000);
    expect(result.candles).toHaveLength(1); // Only today's candle is within 1M
    expect(result.error).toContain('Rate limit');
  });
});
