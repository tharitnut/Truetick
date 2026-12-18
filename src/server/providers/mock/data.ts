import type {
  NormalizedCandle,
  NormalizedNewsItem,
  NormalizedQuote,
  SymbolSearchResult,
} from '../types';
import { getMarketSession } from '@/server/lib/time';

export interface MockSymbolSeed {
  symbol: SymbolSearchResult;
  basePriceCents: number;
  changeCents: number;
  changePctBps: number; // basis points * 100 -> e.g. 125 = 1.25%
}

export const MOCK_SYMBOLS: MockSymbolSeed[] = [
  {
    symbol: {
      market: 'US',
      ticker: 'AAPL',
      name: 'Apple Inc.',
      exchange: 'NASDAQ',
      currency: 'USD',
      providerSymbol: { twelvedata: 'AAPL', finnhub: 'AAPL', sec: '0000320193' },
    },
    basePriceCents: 22850,
    changeCents: 215,
    changePctBps: 95,
  },
  {
    symbol: {
      market: 'US',
      ticker: 'MSFT',
      name: 'Microsoft Corporation',
      exchange: 'NASDAQ',
      currency: 'USD',
      providerSymbol: { twelvedata: 'MSFT', finnhub: 'MSFT', sec: '0000789019' },
    },
    basePriceCents: 44120,
    changeCents: -180,
    changePctBps: -41,
  },
  {
    symbol: {
      market: 'US',
      ticker: 'GOOGL',
      name: 'Alphabet Inc.',
      exchange: 'NASDAQ',
      currency: 'USD',
      providerSymbol: { twelvedata: 'GOOGL', finnhub: 'GOOGL', sec: '0001652044' },
    },
    basePriceCents: 18640,
    changeCents: 310,
    changePctBps: 169,
  },
  {
    symbol: {
      market: 'US',
      ticker: 'AMZN',
      name: 'Amazon.com, Inc.',
      exchange: 'NASDAQ',
      currency: 'USD',
      providerSymbol: { twelvedata: 'AMZN', finnhub: 'AMZN', sec: '0001018724' },
    },
    basePriceCents: 21980,
    changeCents: 145,
    changePctBps: 66,
  },
  {
    symbol: {
      market: 'US',
      ticker: 'NVDA',
      name: 'NVIDIA Corporation',
      exchange: 'NASDAQ',
      currency: 'USD',
      providerSymbol: { twelvedata: 'NVDA', finnhub: 'NVDA', sec: '0001045810' },
    },
    basePriceCents: 13890,
    changeCents: 420,
    changePctBps: 312,
  },
  {
    symbol: {
      market: 'US',
      ticker: 'META',
      name: 'Meta Platforms, Inc.',
      exchange: 'NASDAQ',
      currency: 'USD',
      providerSymbol: { twelvedata: 'META', finnhub: 'META', sec: '0001326801' },
    },
    basePriceCents: 61230,
    changeCents: -450,
    changePctBps: -73,
  },
  {
    symbol: {
      market: 'US',
      ticker: 'TSLA',
      name: 'Tesla, Inc.',
      exchange: 'NASDAQ',
      currency: 'USD',
      providerSymbol: { twelvedata: 'TSLA', finnhub: 'TSLA', sec: '0001318605' },
    },
    basePriceCents: 35210,
    changeCents: 890,
    changePctBps: 259,
  },
  {
    symbol: {
      market: 'US',
      ticker: 'BRK.B',
      name: 'Berkshire Hathaway Inc. Class B',
      exchange: 'NYSE',
      currency: 'USD',
      providerSymbol: { twelvedata: 'BRK.B', finnhub: 'BRK.B', sec: '0001067983' },
    },
    basePriceCents: 46875,
    changeCents: 110,
    changePctBps: 24,
  },
];

function centsToDecimalString(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(cents));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${sign}${whole}.${frac}`;
}

/**
 * Deterministic 32-bit PRNG (Mulberry32) for synthetic candles.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashTicker(ticker: string): number {
  let h = 2166136261;
  for (let i = 0; i < ticker.length; i++) {
    h ^= ticker.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function buildMockQuote(seed: MockSymbolSeed): NormalizedQuote {
  return {
    market: 'US',
    ticker: seed.symbol.ticker,
    price: centsToDecimalString(seed.basePriceCents),
    change: centsToDecimalString(seed.changeCents),
    changePct: centsToDecimalString(seed.changePctBps),
    currency: 'USD',
    asOf: '2026-12-14T21:00:00.000Z',
    delayMinutes: 15,
    session: getMarketSession('US', new Date('2026-12-14T21:00:00.000Z')),
    source: 'mock-provider',
  };
}

export function buildMockCandles(
  seed: MockSymbolSeed,
  from: string,
  to: string
): NormalizedCandle[] {
  const rand = mulberry32(hashTicker(seed.symbol.ticker));
  const candles: NormalizedCandle[] = [];
  // Generate ~260 trading days ending 2026-12-14
  const end = new Date('2026-12-14T00:00:00.000Z');
  const tradingDates: string[] = [];
  const cursor = new Date(end);
  cursor.setUTCDate(cursor.getUTCDate() - 375);

  while (cursor <= end) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      tradingDates.push(cursor.toISOString().slice(0, 10));
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  let currentCents = Math.max(500, Math.round(seed.basePriceCents * 0.85));
  for (const date of tradingDates) {
    const stepBps = Math.round((rand() - 0.48) * 320); // -1.5% to +1.6%
    const openCents = currentCents;
    const closeCents = Math.max(200, openCents + Math.round((openCents * stepBps) / 10000));
    const spreadCents = Math.max(10, Math.round(openCents * (0.005 + rand() * 0.015)));
    const highCents = Math.max(openCents, closeCents) + spreadCents;
    const lowCents = Math.max(100, Math.min(openCents, closeCents) - spreadCents);
    const volume = Math.round(1_500_000 + rand() * 8_500_000);

    if (date >= from && date <= to) {
      candles.push({
        date,
        open: centsToDecimalString(openCents),
        high: centsToDecimalString(highCents),
        low: centsToDecimalString(lowCents),
        close: centsToDecimalString(closeCents),
        volume,
        adjusted: false,
        source: 'mock-provider',
      });
    }
    currentCents = closeCents;
  }

  return candles;
}

export function buildMockNews(seed: MockSymbolSeed): NormalizedNewsItem[] {
  const ticker = seed.symbol.ticker;
  const slug = ticker.toLowerCase().replace(/[^a-z0-9]/g, '-');
  return [
    {
      sourceName: 'Sample Source',
      tier: 'B',
      title: `[SAMPLE] ${seed.symbol.name} (${ticker}) quarterly volume update in synthetic feed`,
      url: `https://example.com/sample-news/${slug}/quarterly-update`,
      publishedAt: '2026-12-14T15:30:00.000Z',
      snippet: `[SAMPLE] Synthetic news snippet for ${ticker} used when USE_MOCK_PROVIDERS=true.`,
      language: 'en',
      matchBasis: `mock_provider_symbol:${ticker}`,
    },
    {
      sourceName: 'Sample Source',
      tier: 'A',
      title: `[SAMPLE] Form 8-K synthetic filing placeholder for ${ticker}`,
      url: `https://example.com/sample-filings/${slug}/8k-placeholder`,
      publishedAt: '2026-12-12T18:00:00.000Z',
      snippet: `[SAMPLE] Synthetic official filing placeholder for ${ticker}.`,
      language: 'en',
      matchBasis: `mock_provider_issuer:${ticker}`,
    },
  ];
}
