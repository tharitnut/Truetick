import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProviderError } from '@/server/providers/types';

const { mockLimit, mockGetQuote } = vi.hoisted(() => ({
  mockLimit: vi.fn(),
  mockGetQuote: vi.fn(),
}));

vi.mock('@/server/db/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/server/db/client')>();
  return {
    ...actual,
    getDb: () => ({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: mockLimit,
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
    quotes: {
      name: 'finnhub',
      getQuote: mockGetQuote,
    },
  }),
}));

vi.mock('@/server/lib/env', () => ({
  isMockProvidersEnabled: () => false,
}));

import { getQuoteCacheTtlMs, getQuoteForSymbol, isQuoteCacheFresh } from './quotes';

describe('quotes service cache TTL and stale fallback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses shorter TTL when market is open than when closed', () => {
    expect(getQuoteCacheTtlMs('open')).toBeLessThan(getQuoteCacheTtlMs('closed'));
    const now = new Date('2026-12-18T16:00:00Z');
    const twoMinutesAgo = new Date(now.getTime() - 2 * 60_000);
    expect(isQuoteCacheFresh(twoMinutesAgo, 'open', now)).toBe(false);
    expect(isQuoteCacheFresh(twoMinutesAgo, 'closed', now)).toBe(true);
  });

  it('returns cached quote without calling provider when fresh', async () => {
    mockLimit.mockResolvedValueOnce([
      {
        symbolId: 1,
        price: '248.13',
        change: '3.41',
        changePct: '1.39',
        currency: 'USD',
        asOf: new Date('2026-12-18T16:00:00Z'),
        delayMinutes: 0,
        session: 'open',
        source: 'finnhub',
        fetchedAt: new Date(),
      },
    ]);

    const res = await getQuoteForSymbol({ id: 1, market: 'US', ticker: 'AAPL' });
    expect(res.stale).toBe(false);
    expect(res.price).toBe('248.13');
    expect(mockGetQuote).not.toHaveBeenCalled();
  });

  it('falls back to stale stored quote when provider fails', async () => {
    const oldFetchedAt = new Date(Date.now() - 2 * 60 * 60_000);
    mockLimit.mockResolvedValueOnce([
      {
        symbolId: 1,
        price: '240.00',
        change: '-1.00',
        changePct: '-0.41',
        currency: 'USD',
        asOf: new Date('2026-12-18T14:00:00Z'),
        delayMinutes: 0,
        session: 'open',
        source: 'finnhub',
        fetchedAt: oldFetchedAt,
      },
    ]);
    mockGetQuote.mockRejectedValueOnce(
      new ProviderError('RATE_LIMITED', 'finnhub', 'Rate limit exceeded', 429)
    );

    const res = await getQuoteForSymbol({ id: 1, market: 'US', ticker: 'AAPL' });
    expect(res.stale).toBe(true);
    expect(res.price).toBe('240.00');
    expect(res.error).toContain('Rate limit');
  });
});
