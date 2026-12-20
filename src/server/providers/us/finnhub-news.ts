import { z } from 'zod';
import { getEnv } from '@/server/lib/env';
import { withRateLimitAndBackoff } from '@/server/lib/rate-limit';
import { ProviderError, type NewsProvider, type NormalizedNewsItem } from '../types';

const FINNHUB_BASE = 'https://finnhub.io/api/v1';

const finnhubNewsItemSchema = z.object({
  id: z.number().optional(),
  datetime: z.number().int().positive(),
  headline: z.string(),
  source: z.string(),
  summary: z.string().optional().default(''),
  url: z.string(),
});

const finnhubNewsArraySchema = z.array(finnhubNewsItemSchema);

export function parseFinnhubNewsResponse(raw: unknown, ticker: string): NormalizedNewsItem[] {
  const parsed = finnhubNewsArraySchema.safeParse(raw);
  if (!parsed.success) {
    console.error('[provider:finnhub] parse failure on /company-news:', parsed.error.issues[0]?.message);
    throw new ProviderError('PARSE_ERROR', 'finnhub', 'Invalid Finnhub company-news response');
  }

  const upper = ticker.trim().toUpperCase();
  const items: NormalizedNewsItem[] = [];

  for (const row of parsed.data.slice(0, 30)) {
    const title = row.headline.trim();
    const url = row.url.trim();
    if (!title || !url) continue;

    items.push({
      sourceName: row.source.trim() || 'Finnhub',
      tier: 'B',
      title,
      url,
      publishedAt: new Date(row.datetime * 1000).toISOString(),
      snippet: row.summary.trim() || null,
      language: 'en',
      matchBasis: `finnhub_company_news:${upper}`,
    });
  }

  return items;
}

export class FinnhubNewsProvider implements NewsProvider {
  readonly name = 'finnhub';

  async getNews(
    symbol: string,
    options?: { since?: string }
  ): Promise<NormalizedNewsItem[]> {
    const ticker = symbol.trim().toUpperCase();
    const apiKey = getEnv().US_NEWS_API_KEY;
    if (!apiKey) {
      throw new ProviderError('UNAUTHORIZED', 'finnhub', 'Missing Finnhub API key (US_NEWS_API_KEY)', 401);
    }

    const toDate = new Date();
    const fromDate = options?.since
      ? new Date(options.since)
      : new Date(toDate.getTime() - 30 * 86_400_000);
    const fromStr = fromDate.toISOString().slice(0, 10);
    const toStr = toDate.toISOString().slice(0, 10);

    const endpoint = `/company-news?symbol=${encodeURIComponent(ticker)}&from=${fromStr}&to=${toStr}`;

    return withRateLimitAndBackoff('finnhub', async () => {
      let res: Response;
      try {
        res = await fetch(`${FINNHUB_BASE}${endpoint}`, {
          headers: { 'X-Finnhub-Token': apiKey },
          cache: 'no-store',
        });
      } catch {
        throw new ProviderError('UPSTREAM_ERROR', 'finnhub', 'Network error calling Finnhub /company-news');
      }

      if (res.status === 429) {
        throw new ProviderError('RATE_LIMITED', 'finnhub', 'Finnhub rate limited on /company-news', 429);
      }
      if (res.status === 401 || res.status === 403) {
        throw new ProviderError('UNAUTHORIZED', 'finnhub', 'Finnhub unauthorized on /company-news', res.status);
      }
      if (!res.ok) {
        throw new ProviderError('UPSTREAM_ERROR', 'finnhub', `Finnhub HTTP ${res.status} on /company-news`, res.status);
      }

      const json: unknown = await res.json().catch(() => {
        throw new ProviderError('PARSE_ERROR', 'finnhub', 'Non-JSON response from Finnhub /company-news');
      });

      return parseFinnhubNewsResponse(json, ticker);
    });
  }
}
