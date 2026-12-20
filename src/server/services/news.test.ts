import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProviderError } from '@/server/providers/types';

const {
  mockGetServerSession,
  mockSecGetNews,
  mockFinnhubGetNews,
  mockUpsertedUrls,
  mockRecordedStatuses,
} = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockSecGetNews: vi.fn(),
  mockFinnhubGetNews: vi.fn(),
  mockUpsertedUrls: [] as string[],
  mockRecordedStatuses: [] as { sourceKey: string; lastError: string | null }[],
}));

vi.mock('@/server/auth/session', () => ({
  getServerSession: mockGetServerSession,
}));

vi.mock('@/server/providers/registry', () => ({
  getProviders: () => ({
    newsSources: [
      { name: 'sec-edgar', getNews: mockSecGetNews },
      { name: 'finnhub', getNews: mockFinnhubGetNews },
    ],
  }),
}));

vi.mock('@/server/db/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/server/db/client')>();
  return {
    ...actual,
    getDb: () => ({
      insert: (table: unknown) => ({
        values: (vals: unknown) => {
          if (table === actual.schema.providerStatus) {
            const v = vals as { sourceKey: string; lastError: string | null };
            mockRecordedStatuses.push({ sourceKey: v.sourceKey, lastError: v.lastError });
            return {
              onConflictDoUpdate: vi.fn().mockResolvedValue(undefined),
            };
          }
          if (table === actual.schema.newsItems) {
            const arr = vals as { urlCanonical: string }[];
            mockUpsertedUrls.push(...arr.map((a) => a.urlCanonical));
            return {
              onConflictDoUpdate: () => ({
                returning: vi
                  .fn()
                  .mockResolvedValue(arr.map((a, idx) => ({ id: idx + 1, urlCanonical: a.urlCanonical }))),
              }),
            };
          }
          return {
            onConflictDoNothing: vi.fn().mockResolvedValue(undefined),
          };
        },
      }),
    }),
  };
});

import { GET as newsApiGet } from '@/app/api/news/route';
import {
  prepareNewsItemForIngestion,
  refreshNewsForSymbol,
  stripHtmlToText,
} from './news';

describe('news ingestion, sanitization, and source resilience', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpsertedUrls.length = 0;
    mockRecordedStatuses.length = 0;
  });

  it('canonicalizes duplicate URLs with different utm params to the same key', () => {
    const now = new Date('2026-12-20T10:00:00Z');
    const a = prepareNewsItemForIngestion(
      {
        sourceName: 'Reuters',
        tier: 'B',
        title: 'Headline',
        url: 'https://reuters.com/tech/a/?utm_source=x',
        publishedAt: '2026-12-20T09:00:00Z',
        snippet: null,
        language: 'en',
        matchBasis: 'finnhub_company_news:AAPL',
      },
      now
    );
    const b = prepareNewsItemForIngestion(
      {
        sourceName: 'Reuters',
        tier: 'B',
        title: 'Headline',
        url: 'https://REUTERS.COM/tech/a?utm_campaign=y',
        publishedAt: '2026-12-20T09:00:00Z',
        snippet: null,
        language: 'en',
        matchBasis: 'finnhub_company_news:AAPL',
      },
      now
    );

    expect(a?.urlCanonical).toBe('https://reuters.com/tech/a');
    expect(a?.urlCanonical).toBe(b?.urlCanonical);
  });

  it('rejects items published more than 5 minutes in the future', () => {
    const now = new Date('2026-12-20T10:00:00Z');
    const futureItem = prepareNewsItemForIngestion(
      {
        sourceName: 'Reuters',
        tier: 'B',
        title: 'Future headline',
        url: 'https://reuters.com/tech/future',
        publishedAt: '2026-12-20T10:10:00Z',
        snippet: null,
        language: 'en',
        matchBasis: 'finnhub_company_news:AAPL',
      },
      now
    );
    expect(futureItem).toBeNull();
  });

  it('rejects javascript: and data: URLs at ingestion', () => {
    const now = new Date('2026-12-20T10:00:00Z');
    expect(
      prepareNewsItemForIngestion(
        {
          sourceName: 'Bad',
          tier: 'B',
          title: 'XSS link',
          url: 'javascript:alert(1)',
          publishedAt: '2026-12-20T09:00:00Z',
          snippet: null,
          language: 'en',
          matchBasis: 'test',
        },
        now
      )
    ).toBeNull();

    expect(
      prepareNewsItemForIngestion(
        {
          sourceName: 'Bad',
          tier: 'B',
          title: 'Data link',
          url: 'data:text/html,<script>alert(1)</script>',
          publishedAt: '2026-12-20T09:00:00Z',
          snippet: null,
          language: 'en',
          matchBasis: 'test',
        },
        now
      )
    ).toBeNull();
  });

  it('strips HTML tags from snippet to plain text and enforces matchBasis', () => {
    expect(stripHtmlToText("<script>alert('xss')</script>Plain <b>summary</b>.")).toBe(
      "alert('xss') Plain summary ."
    );

    const noBasis = prepareNewsItemForIngestion({
      sourceName: 'Reuters',
      tier: 'B',
      title: 'Title',
      url: 'https://reuters.com/a',
      publishedAt: '2026-12-20T09:00:00Z',
      snippet: 'text',
      language: 'en',
      matchBasis: '',
    });
    expect(noBasis).toBeNull();
  });

  it('keeps working when one source fails and records its error status', async () => {
    mockSecGetNews.mockRejectedValueOnce(
      new ProviderError('UPSTREAM_ERROR', 'sec-edgar', 'SEC unreachable', 503)
    );
    mockFinnhubGetNews.mockResolvedValueOnce([
      {
        sourceName: 'Reuters',
        tier: 'B',
        title: 'Apple update',
        url: 'https://reuters.com/apple-1',
        publishedAt: '2026-12-20T08:00:00Z',
        snippet: 'Summary',
        language: 'en',
        matchBasis: 'finnhub_company_news:AAPL',
      },
    ]);

    await refreshNewsForSymbol({ id: 1, market: 'US', ticker: 'AAPL' });

    expect(mockUpsertedUrls).toEqual(['https://reuters.com/apple-1']);
    expect(mockRecordedStatuses).toEqual([
      { sourceKey: 'US:AAPL:sec-edgar', lastError: 'SEC unreachable' },
      { sourceKey: 'US:AAPL:finnhub', lastError: null },
    ]);
  });

  it('returns 401 for unauthenticated /api/news requests', async () => {
    mockGetServerSession.mockResolvedValueOnce(null);
    const res = await newsApiGet(new Request('http://localhost/api/news'));
    expect(res.status).toBe(401);
  });
});
