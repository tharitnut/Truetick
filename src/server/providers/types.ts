import { z } from 'zod';
import type { Market, MarketSession } from '@/server/lib/time';

export type ProviderErrorKind =
  | 'RATE_LIMITED'
  | 'UPSTREAM_ERROR'
  | 'PARSE_ERROR'
  | 'NOT_FOUND'
  | 'UNAUTHORIZED';

export class ProviderError extends Error {
  readonly kind: ProviderErrorKind;
  readonly provider: string;
  readonly statusCode?: number;

  constructor(
    kind: ProviderErrorKind,
    provider: string,
    message: string,
    statusCode?: number
  ) {
    super(message);
    this.name = 'ProviderError';
    this.kind = kind;
    this.provider = provider;
    this.statusCode = statusCode;
  }
}

export const decimalStringSchema = z
  .string()
  .regex(/^-?\d+(\.\d+)?$/, 'Expected decimal string');

export const normalizedQuoteSchema = z.object({
  market: z.enum(['US']),
  ticker: z.string().min(1),
  price: decimalStringSchema,
  change: decimalStringSchema,
  changePct: decimalStringSchema,
  currency: z.enum(['USD']),
  asOf: z.string().datetime({ offset: true }),
  delayMinutes: z.number().int().nonnegative().nullable(),
  session: z.enum(['open', 'closed', 'pre', 'post']),
  source: z.string().min(1),
});

export type NormalizedQuote = z.infer<typeof normalizedQuoteSchema>;

export const normalizedCandleSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  open: decimalStringSchema,
  high: decimalStringSchema,
  low: decimalStringSchema,
  close: decimalStringSchema,
  volume: z.number().int().nonnegative(),
  adjusted: z.boolean(),
  source: z.string().min(1),
});

export type NormalizedCandle = z.infer<typeof normalizedCandleSchema>;

export const normalizedNewsItemSchema = z.object({
  sourceName: z.string().min(1),
  tier: z.enum(['A', 'B']),
  title: z.string().min(1),
  url: z.string().url(),
  publishedAt: z.string().datetime({ offset: true }),
  snippet: z.string().nullable(),
  language: z.string().min(2),
  matchBasis: z.string().min(1),
});

export type NormalizedNewsItem = z.infer<typeof normalizedNewsItemSchema>;

export const symbolSearchResultSchema = z.object({
  market: z.enum(['US']),
  ticker: z.string().min(1),
  name: z.string().min(1),
  exchange: z.string().min(1),
  currency: z.enum(['USD']),
  providerSymbol: z.record(z.string(), z.string()),
});

export type SymbolSearchResult = z.infer<typeof symbolSearchResultSchema>;

export interface QuoteProvider {
  readonly name: string;
  getQuote(symbol: string, market?: Market): Promise<NormalizedQuote>;
}

export interface HistoryProvider {
  readonly name: string;
  getDaily(symbol: string, from: string, to: string, market?: Market): Promise<NormalizedCandle[]>;
}

export interface NewsProvider {
  readonly name: string;
  getNews(
    symbol: string,
    options?: { since?: string; market?: Market }
  ): Promise<NormalizedNewsItem[]>;
}

export interface SymbolSearchProvider {
  readonly name: string;
  search(query: string, market?: Market): Promise<SymbolSearchResult[]>;
}

export type { Market, MarketSession };
