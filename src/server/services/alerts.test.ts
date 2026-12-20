import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockGetServerSession,
  mockWhereSelect,
  mockLimitSelect,
  mockUpdateReturning,
  mockDeleteReturning,
} = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockWhereSelect: vi.fn(),
  mockLimitSelect: vi.fn(),
  mockUpdateReturning: vi.fn(),
  mockDeleteReturning: vi.fn(),
}));

vi.mock('@/server/auth/session', () => ({
  getServerSession: mockGetServerSession,
}));

vi.mock('@/server/db/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/server/db/client')>();
  return {
    ...actual,
    getDb: () => ({
      select: () => ({
        from: () => ({
          where: (...args: unknown[]) => {
            mockWhereSelect(...args);
            return {
              limit: mockLimitSelect,
              then: (resolve: (v: unknown) => void) =>
                Promise.resolve(mockWhereSelect.mock.results.at(-1)?.value ?? []).then(resolve),
            };
          },
        }),
      }),
      update: () => ({
        set: () => ({
          where: () => ({
            returning: mockUpdateReturning,
          }),
        }),
      }),
      delete: () => ({
        where: () => ({
          returning: mockDeleteReturning,
        }),
      }),
    }),
  };
});

import { DELETE as alertDelete } from '@/app/api/alerts/[alertId]/route';
import { GET as alertsGet } from '@/app/api/alerts/route';
import {
  AlertError,
  createAlertForUser,
  createAlertSchema,
  evaluateAlertsForSymbol,
} from './alerts';

describe('price alerts validation, limits, auth, and single-trigger evaluation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects non-positive thresholds', () => {
    expect(createAlertSchema.safeParse({ symbolId: 1, condition: 'above', threshold: '0' }).success).toBe(false);
    expect(createAlertSchema.safeParse({ symbolId: 1, condition: 'below', threshold: '-10' }).success).toBe(false);
    expect(createAlertSchema.safeParse({ symbolId: 1, condition: 'above', threshold: '250.50' }).success).toBe(true);
  });

  it('enforces 20 active alerts per user', async () => {
    mockLimitSelect
      .mockResolvedValueOnce([{ id: 1 }]) // symbol exists
    ;
    mockWhereSelect
      .mockReturnValueOnce([{ id: 1 }])
      .mockReturnValueOnce([{ value: 20 }]);

    await expect(
      createAlertForUser('user-1', { symbolId: 1, condition: 'above', threshold: '250' })
    ).rejects.toBeInstanceOf(AlertError);
  });

  it('triggers matching alert once when price crosses threshold', async () => {
    mockWhereSelect.mockReturnValueOnce([
      { id: 10, symbolId: 1, condition: 'above', threshold: '240.00', active: true, triggeredAt: null },
      { id: 11, symbolId: 1, condition: 'below', threshold: '200.00', active: true, triggeredAt: null },
    ]);
    mockUpdateReturning.mockResolvedValueOnce([{ id: 10 }]);

    const count = await evaluateAlertsForSymbol(1, '245.00');
    expect(count).toBe(1);
    expect(mockUpdateReturning).toHaveBeenCalledTimes(1);
  });

  it('requires auth for /api/alerts and returns 404 for another user alert', async () => {
    mockGetServerSession.mockResolvedValueOnce(null);
    const unauth = await alertsGet();
    expect(unauth.status).toBe(401);

    mockGetServerSession.mockResolvedValueOnce({
      user: { id: 'user-a', name: 'A', email: 'a@example.com' },
    });
    mockDeleteReturning.mockResolvedValueOnce([]);
    const notOwner = await alertDelete(new Request('http://localhost/api/alerts/99'), {
      params: Promise.resolve({ alertId: '99' }),
    });
    expect(notOwner.status).toBe(404);
  });
});
