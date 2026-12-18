import { describe, expect, it } from 'vitest';
import {
  MockHistoryProvider,
  MockNewsProvider,
  MockQuoteProvider,
  MockSymbolSearchProvider,
} from './index';
import {
  ProviderError,
  normalizedCandleSchema,
  normalizedNewsItemSchema,
  normalizedQuoteSchema,
  symbolSearchResultSchema,
} from '../types';

describe('Mock providers', () => {
  const quotes = new MockQuoteProvider();
  const history = new MockHistoryProvider();
  const news = new MockNewsProvider();
  const search = new MockSymbolSearchProvider();

  it('returns valid normalized quote shapes', async () => {
    const q = await quotes.getQuote('AAPL');
    expect(() => normalizedQuoteSchema.parse(q)).not.toThrow();
    expect(q.currency).toBe('USD');
    expect(q.source).toBe('mock-provider');
  });

  it('throws ProviderError NOT_FOUND for unknown symbols', async () => {
    await expect(quotes.getQuote('UNKNOWN_TICKER')).rejects.toBeInstanceOf(ProviderError);
  });

  it('returns deterministic daily candles matching normalized schema', async () => {
    const first = await history.getDaily('MSFT', '2026-01-01', '2026-12-14');
    const second = await history.getDaily('MSFT', '2026-01-01', '2026-12-14');
    expect(first.length).toBeGreaterThan(200);
    expect(first).toEqual(second);
    for (const c of first.slice(0, 10)) {
      expect(() => normalizedCandleSchema.parse(c)).not.toThrow();
    }
  });

  it('returns clearly labelled [SAMPLE] news items from Sample Source', async () => {
    const items = await news.getNews('NVDA');
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(() => normalizedNewsItemSchema.parse(item)).not.toThrow();
      expect(item.sourceName).toBe('Sample Source');
      expect(item.title.startsWith('[SAMPLE]')).toBe(true);
      expect(item.matchBasis).toContain('NVDA');
    }
  });

  it('searches mock symbols and returns normalized search results', async () => {
    const results = await search.search('AA');
    expect(results.length).toBe(1);
    expect(results[0].ticker).toBe('AAPL');
    expect(() => symbolSearchResultSchema.parse(results[0])).not.toThrow();
  });
});
