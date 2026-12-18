import { isMockProvidersEnabled } from '@/server/lib/env';
import type { Market } from '@/server/lib/time';
import {
  MockHistoryProvider,
  MockNewsProvider,
  MockQuoteProvider,
  MockSymbolSearchProvider,
} from './mock';
import type {
  HistoryProvider,
  NewsProvider,
  QuoteProvider,
  SymbolSearchProvider,
} from './types';

export interface ProviderRegistry {
  quotes: QuoteProvider;
  history: HistoryProvider;
  news: NewsProvider;
  search: SymbolSearchProvider;
}

/**
 * Resolve market data and news providers for a market from environment config.
 * Real US adapters will be wired here in Phases 3 and 4.
 */
export function getProviders(market: Market = 'US'): ProviderRegistry {
  if (market !== 'US') {
    throw new Error(`Unsupported market: ${market}`);
  }

  if (!isMockProvidersEnabled()) {
    throw new Error('Real US providers are not implemented yet; set USE_MOCK_PROVIDERS=true');
  }

  return {
    quotes: new MockQuoteProvider(),
    history: new MockHistoryProvider(),
    news: new MockNewsProvider(),
    search: new MockSymbolSearchProvider(),
  };
}
