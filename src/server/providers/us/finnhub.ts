import Decimal from 'decimal.js';
import { z } from 'zod';
import { getEnv } from '@/server/lib/env';
import { withRateLimitAndBackoff } from '@/server/lib/rate-limit';
import { getMarketSession } from '@/server/lib/time';
import {
  ProviderError,
  type NormalizedQuote,
  type QuoteProvider,
  type SymbolSearchProvider,
  type SymbolSearchResult,
} from '../types';

const FINNHUB_BASE = 'https://finnhub.io/api/v1';

export const finnhubQuoteSchema = z.object({
  c: z.number().finite(),
  d: z.number().finite().nullable(),
  dp: z.number().finite().nullable(),
  h: z.number().finite().optional(),
  l: z.number().finite().optional(),
  o: z.number().finite().optional(),
  pc: z.number().finite().optional(),
  t: z.number().int(),
});

export const finnhubSearchSchema = z.object({
  count: z.number().int().optional(),
  result: z.array(
    z.object({
      description: z.string(),
      displaySymbol: z.string(),
      symbol: z.string(),
      type: z.string(),
    })
  ),
});

function mapHttpError(status: number, endpoint: string): ProviderError {
  if (status === 429) {
    return new ProviderError('RATE_LIMITED', 'finnhub', `Finnhub rate limited on ${endpoint}`, 429);
  }
  if (status === 401 || status === 403) {
    return new ProviderError('UNAUTHORIZED', 'finnhub', `Finnhub unauthorized on ${endpoint}`, status);
  }
  if (status === 404) {
    return new ProviderError('NOT_FOUND', 'finnhub', `Finnhub not found on ${endpoint}`, 404);
  }
  return new ProviderError('UPSTREAM_ERROR', 'finnhub', `Finnhub HTTP ${status} on ${endpoint}`, status);
}

export function parseFinnhubQuoteResponse(raw: unknown, ticker: string): NormalizedQuote {
  const parsed = finnhubQuoteSchema.safeParse(raw);
  if (!parsed.success) {
    console.error('[provider:finnhub] parse failure on /quote:', parsed.error.issues[0]?.message);
    throw new ProviderError('PARSE_ERROR', 'finnhub', 'Invalid Finnhub quote response');
  }

  const data = parsed.data;
  if (data.c === 0 && data.t === 0) {
    throw new ProviderError('NOT_FOUND', 'finnhub', `Symbol not found: ${ticker}`, 404);
  }

  const asOfDate = data.t > 0 ? new Date(data.t * 1000) : new Date();
  return {
    market: 'US',
    ticker: ticker.toUpperCase(),
    price: new Decimal(data.c).toFixed(2),
    change: new Decimal(data.d ?? 0).toFixed(2),
    changePct: new Decimal(data.dp ?? 0).toFixed(2),
    currency: 'USD',
    asOf: asOfDate.toISOString(),
    delayMinutes: 0,
    session: getMarketSession('US'),
    source: 'finnhub',
  };
}

export class FinnhubQuoteProvider implements QuoteProvider {
  readonly name = 'finnhub';

  async getQuote(symbol: string): Promise<NormalizedQuote> {
    const ticker = symbol.trim().toUpperCase();
    const apiKey = getEnv().US_NEWS_API_KEY;
    if (!apiKey) {
      throw new ProviderError('UNAUTHORIZED', 'finnhub', 'Missing Finnhub API key (US_NEWS_API_KEY)', 401);
    }

    const endpoint = `/quote?symbol=${encodeURIComponent(ticker)}`;
    return withRateLimitAndBackoff('finnhub', async () => {
      let res: Response;
      try {
        res = await fetch(`${FINNHUB_BASE}${endpoint}`, {
          headers: { 'X-Finnhub-Token': apiKey },
          cache: 'no-store',
        });
      } catch {
        throw new ProviderError('UPSTREAM_ERROR', 'finnhub', 'Network error calling Finnhub /quote');
      }

      if (!res.ok) {
        throw mapHttpError(res.status, '/quote');
      }

      const json: unknown = await res.json().catch(() => {
        throw new ProviderError('PARSE_ERROR', 'finnhub', 'Non-JSON response from Finnhub /quote');
      });
      return parseFinnhubQuoteResponse(json, ticker);
    });
  }
}

export class FinnhubSymbolSearchProvider implements SymbolSearchProvider {
  readonly name = 'finnhub';

  async search(query: string): Promise<SymbolSearchResult[]> {
    const q = query.trim();
    if (!q) return [];

    const apiKey = getEnv().US_NEWS_API_KEY;
    if (!apiKey) {
      throw new ProviderError('UNAUTHORIZED', 'finnhub', 'Missing Finnhub API key (US_NEWS_API_KEY)', 401);
    }

    const endpoint = `/search?q=${encodeURIComponent(q)}&exchange=US`;
    return withRateLimitAndBackoff('finnhub', async () => {
      let res: Response;
      try {
        res = await fetch(`${FINNHUB_BASE}${endpoint}`, {
          headers: { 'X-Finnhub-Token': apiKey },
          cache: 'no-store',
        });
      } catch {
        throw new ProviderError('UPSTREAM_ERROR', 'finnhub', 'Network error calling Finnhub /search');
      }

      if (!res.ok) {
        throw mapHttpError(res.status, '/search');
      }

      const json: unknown = await res.json().catch(() => {
        throw new ProviderError('PARSE_ERROR', 'finnhub', 'Non-JSON response from Finnhub /search');
      });
      const parsed = finnhubSearchSchema.safeParse(json);
      if (!parsed.success) {
        console.error('[provider:finnhub] parse failure on /search');
        throw new ProviderError('PARSE_ERROR', 'finnhub', 'Invalid Finnhub search response');
      }

      return parsed.data.result
        .filter((item) => item.symbol && !item.symbol.includes(':'))
        .slice(0, 10)
        .map((item) => ({
          market: 'US' as const,
          ticker: item.symbol.toUpperCase(),
          name: item.description || item.symbol,
          exchange: 'US',
          currency: 'USD' as const,
          providerSymbol: { finnhub: item.symbol, twelvedata: item.symbol },
        }));
    });
  }
}
