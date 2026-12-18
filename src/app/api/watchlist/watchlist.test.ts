import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockGetServerSession, mockListWatchlist, mockFollowSymbol, mockUnfollowSymbol } =
  vi.hoisted(() => ({
    mockGetServerSession: vi.fn(),
    mockListWatchlist: vi.fn(),
    mockFollowSymbol: vi.fn(),
    mockUnfollowSymbol: vi.fn(),
  }));

vi.mock('@/server/auth/session', () => ({
  getServerSession: mockGetServerSession,
}));

vi.mock('@/server/services/watchlist', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/server/services/watchlist')>();
  return {
    ...actual,
    listWatchlist: mockListWatchlist,
    followSymbol: mockFollowSymbol,
    unfollowSymbol: mockUnfollowSymbol,
  };
});

import { GET as searchGet } from '@/app/api/search/route';
import { DELETE as watchlistDelete } from '@/app/api/watchlist/[symbolId]/route';
import { GET as watchlistGet, POST as watchlistPost } from '@/app/api/watchlist/route';
import { WatchlistError, noteInputSchema } from '@/server/services/watchlist';

describe('Watchlist & search API authorization and validation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 for unauthenticated requests to search and watchlist', async () => {
    mockGetServerSession.mockResolvedValue(null);

    const r1 = await watchlistGet();
    expect(r1.status).toBe(401);

    const r2 = await watchlistPost(
      new Request('http://localhost/api/watchlist', {
        method: 'POST',
        body: JSON.stringify({ market: 'US', ticker: 'AAPL' }),
      })
    );
    expect(r2.status).toBe(401);

    const r3 = await watchlistDelete(new Request('http://localhost/api/watchlist/1'), {
      params: Promise.resolve({ symbolId: '1' }),
    });
    expect(r3.status).toBe(401);

    const r4 = await searchGet(new Request('http://localhost/api/search?q=AAPL&market=US'));
    expect(r4.status).toBe(401);
  });

  it('returns 404 when deleting a missing or another user watchlist item', async () => {
    mockGetServerSession.mockResolvedValue({
      user: { id: 'user-a', name: 'A', email: 'a@example.com' },
    });
    mockUnfollowSymbol.mockResolvedValue(false);

    const res = await watchlistDelete(new Request('http://localhost/api/watchlist/99'), {
      params: Promise.resolve({ symbolId: '99' }),
    });
    expect(mockUnfollowSymbol).toHaveBeenCalledWith('user-a', 99);
    expect(res.status).toBe(404);
  });

  it('handles idempotent follow (200) and enforced 50-symbol limit (422)', async () => {
    mockGetServerSession.mockResolvedValue({
      user: { id: 'user-a', name: 'A', email: 'a@example.com' },
    });

    mockFollowSymbol.mockResolvedValueOnce({
      symbolId: 1,
      ticker: 'AAPL',
      alreadyFollowed: true,
    });
    const dupRes = await watchlistPost(
      new Request('http://localhost/api/watchlist', {
        method: 'POST',
        body: JSON.stringify({ market: 'US', ticker: 'AAPL' }),
      })
    );
    expect(dupRes.status).toBe(200);

    mockFollowSymbol.mockRejectedValueOnce(
      new WatchlistError('Watchlist limit reached (maximum 50 symbols).', 422)
    );
    const limitRes = await watchlistPost(
      new Request('http://localhost/api/watchlist', {
        method: 'POST',
        body: JSON.stringify({ market: 'US', ticker: 'MSFT' }),
      })
    );
    expect(limitRes.status).toBe(422);
    const body = (await limitRes.json()) as { error: string };
    expect(body.error).toContain('50');
  });

  it('rejects private notes exceeding 500 characters', () => {
    const tooLong = 'x'.repeat(501);
    expect(noteInputSchema.safeParse({ note: tooLong }).success).toBe(false);
    expect(noteInputSchema.safeParse({ note: 'valid note' }).success).toBe(true);
  });

  it('returns 400 for out-of-range 32-bit symbolId', async () => {
    mockGetServerSession.mockResolvedValue({
      user: { id: 'user-a', name: 'A', email: 'a@example.com' },
    });

    const res = await watchlistDelete(new Request('http://localhost/api/watchlist/999999999999'), {
      params: Promise.resolve({ symbolId: '999999999999' }),
    });
    expect(res.status).toBe(400);
    expect(mockUnfollowSymbol).not.toHaveBeenCalled();
  });
});
