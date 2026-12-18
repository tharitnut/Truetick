import {
  ProviderError,
  type HistoryProvider,
  type NewsProvider,
  type NormalizedCandle,
  type NormalizedNewsItem,
  type NormalizedQuote,
  type QuoteProvider,
  type SymbolSearchProvider,
  type SymbolSearchResult,
} from '../types';
import {
  MOCK_SYMBOLS,
  buildMockCandles,
  buildMockNews,
  buildMockQuote,
  type MockSymbolSeed,
} from './data';

function findSeedOrThrow(symbol: string): MockSymbolSeed {
  const upper = symbol.trim().toUpperCase();
  const found = MOCK_SYMBOLS.find((s) => s.symbol.ticker === upper);
  if (!found) {
    throw new ProviderError('NOT_FOUND', 'mock-provider', `Symbol not found: ${upper}`, 404);
  }
  return found;
}

export class MockQuoteProvider implements QuoteProvider {
  readonly name = 'mock-provider';

  async getQuote(symbol: string): Promise<NormalizedQuote> {
    return buildMockQuote(findSeedOrThrow(symbol));
  }
}

export class MockHistoryProvider implements HistoryProvider {
  readonly name = 'mock-provider';

  async getDaily(symbol: string, from: string, to: string): Promise<NormalizedCandle[]> {
    return buildMockCandles(findSeedOrThrow(symbol), from, to);
  }
}

export class MockNewsProvider implements NewsProvider {
  readonly name = 'mock-provider';

  async getNews(
    symbol: string,
    options?: { since?: string }
  ): Promise<NormalizedNewsItem[]> {
    const items = buildMockNews(findSeedOrThrow(symbol));
    if (!options?.since) {
      return items;
    }
    const sinceMs = new Date(options.since).getTime();
    return items.filter((item) => new Date(item.publishedAt).getTime() >= sinceMs);
  }
}

export class MockSymbolSearchProvider implements SymbolSearchProvider {
  readonly name = 'mock-provider';

  async search(query: string): Promise<SymbolSearchResult[]> {
    const q = query.trim().toUpperCase();
    if (!q) return [];
    return MOCK_SYMBOLS.filter(
      (s) => s.symbol.ticker.includes(q) || s.symbol.name.toUpperCase().includes(q)
    )
      .slice(0, 10)
      .map((s) => s.symbol);
  }
}
