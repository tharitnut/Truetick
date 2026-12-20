import { isMockProvidersEnabled } from '@/server/lib/env';
import type { Market } from '@/server/lib/time';
import {
  MockHistoryProvider,
  MockNewsProvider,
  MockQuoteProvider,
  MockSymbolSearchProvider,
} from './mock';
import {
  ProviderError,
  type HistoryProvider,
  type NewsProvider,
  type QuoteProvider,
  type SymbolSearchProvider,
} from './types';
import { FinnhubQuoteProvider, FinnhubSymbolSearchProvider } from './us/finnhub';
import { TwelveDataHistoryProvider } from './us/twelvedata';

export interface ProviderRegistry {
  quotes: QuoteProvider;
  history: HistoryProvider;
  news: NewsProvider;
  search: SymbolSearchProvider;
}

class UnimplementedNewsProvider implements NewsProvider {
  readonly name = 'unconfigured';

  async getNews(): Promise<never> {
    throw new ProviderError('UPSTREAM_ERROR', 'news', 'Real news providers will be added in Phase 4');
  }
}

/**
 * Resolve market data and news providers for a market from environment config.
 * Never returns mock data when USE_MOCK_PROVIDERS=false.
 */
export function getProviders(market: Market = 'US'): ProviderRegistry {
  if (market !== 'US') {
    throw new Error(`Unsupported market: ${market}`);
  }

  if (isMockProvidersEnabled()) {
    return {
      quotes: new MockQuoteProvider(),
      history: new MockHistoryProvider(),
      news: new MockNewsProvider(),
      search: new MockSymbolSearchProvider(),
    };
  }

  return {
    quotes: new FinnhubQuoteProvider(),
    history: new TwelveDataHistoryProvider(),
    news: new UnimplementedNewsProvider(),
    search: new FinnhubSymbolSearchProvider(),
  };
}
