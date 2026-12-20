import Decimal from 'decimal.js';
import { z } from 'zod';
import { getEnv } from '@/server/lib/env';
import { withRateLimitAndBackoff } from '@/server/lib/rate-limit';
import {
  ProviderError,
  decimalStringSchema,
  type HistoryProvider,
  type NormalizedCandle,
} from '../types';

const TWELVEDATA_BASE = 'https://api.twelvedata.com';

const twelveDataErrorSchema = z.object({
  status: z.literal('error'),
  code: z.number().optional(),
  message: z.string().optional(),
});

export const twelveDataTimeSeriesSchema = z.object({
  meta: z.object({
    symbol: z.string(),
    interval: z.string().optional(),
    currency: z.string().optional(),
  }),
  values: z.array(
    z.object({
      datetime: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      open: decimalStringSchema,
      high: decimalStringSchema,
      low: decimalStringSchema,
      close: decimalStringSchema,
      volume: z.string().regex(/^\d+$/),
    })
  ),
  status: z.literal('ok'),
});

function mapTwelveDataStatus(status: number, message?: string): ProviderError {
  if (status === 429) {
    return new ProviderError('RATE_LIMITED', 'twelvedata', message ?? 'Twelve Data rate limited', 429);
  }
  if (status === 401 || status === 403) {
    return new ProviderError('UNAUTHORIZED', 'twelvedata', message ?? 'Twelve Data unauthorized', status);
  }
  if (status === 404) {
    return new ProviderError('NOT_FOUND', 'twelvedata', message ?? 'Symbol not found on Twelve Data', 404);
  }
  return new ProviderError('UPSTREAM_ERROR', 'twelvedata', message ?? `Twelve Data HTTP ${status}`, status);
}

export function parseTwelveDataTimeSeries(raw: unknown): NormalizedCandle[] {
  const errCheck = twelveDataErrorSchema.safeParse(raw);
  if (errCheck.success) {
    const code = errCheck.data.code ?? 500;
    throw mapTwelveDataStatus(code, errCheck.data.message);
  }

  const parsed = twelveDataTimeSeriesSchema.safeParse(raw);
  if (!parsed.success) {
    console.error('[provider:twelvedata] parse failure on /time_series:', parsed.error.issues[0]?.message);
    throw new ProviderError('PARSE_ERROR', 'twelvedata', 'Invalid Twelve Data time_series response');
  }

  return parsed.data.values
    .map((v) => ({
      date: v.datetime,
      open: new Decimal(v.open).toFixed(4),
      high: new Decimal(v.high).toFixed(4),
      low: new Decimal(v.low).toFixed(4),
      close: new Decimal(v.close).toFixed(4),
      volume: Number(v.volume),
      adjusted: true,
      source: 'twelvedata',
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export class TwelveDataHistoryProvider implements HistoryProvider {
  readonly name = 'twelvedata';

  async getDaily(symbol: string, from: string, to: string): Promise<NormalizedCandle[]> {
    const ticker = symbol.trim().toUpperCase();
    const apiKey = getEnv().US_QUOTE_API_KEY;
    if (!apiKey) {
      throw new ProviderError(
        'UNAUTHORIZED',
        'twelvedata',
        'Missing Twelve Data API key (US_QUOTE_API_KEY)',
        401
      );
    }

    const params = new URLSearchParams({
      symbol: ticker,
      interval: '1day',
      start_date: from,
      end_date: to,
      order: 'ASC',
      outputsize: '400',
    });

    return withRateLimitAndBackoff('twelvedata', async () => {
      let res: Response;
      try {
        res = await fetch(`${TWELVEDATA_BASE}/time_series?${params.toString()}`, {
          headers: { Authorization: `apikey ${apiKey}` },
          cache: 'no-store',
        });
      } catch {
        throw new ProviderError('UPSTREAM_ERROR', 'twelvedata', 'Network error calling Twelve Data /time_series');
      }

      if (!res.ok) {
        throw mapTwelveDataStatus(res.status);
      }

      const json: unknown = await res.json().catch(() => {
        throw new ProviderError('PARSE_ERROR', 'twelvedata', 'Non-JSON response from Twelve Data /time_series');
      });
      return parseTwelveDataTimeSeries(json);
    });
  }
}
