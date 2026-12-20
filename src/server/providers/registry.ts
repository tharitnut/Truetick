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
import { FinnhubQuoteProvider, FinnhubSymbolSearchProvider } from './us/finnhub';
import { FinnhubNewsProvider } from './us/finnhub-news';
import { SecEdgarNewsProvider } from './us/sec-edgar';
import { TwelveDataHistoryProvider } from './us/twelvedata';

export interface ProviderRegistry {
  quotes: QuoteProvider;
  history: HistoryProvider;
  newsSources: NewsProvider[];
  search: SymbolSearchProvider;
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
      newsSources: [new MockNewsProvider()],
      search: new MockSymbolSearchProvider(),
    };
  }

  return {
    quotes: new FinnhubQuoteProvider(),
    history: new TwelveDataHistoryProvider(),
    newsSources: [new SecEdgarNewsProvider(), new FinnhubNewsProvider()],
    search: new FinnhubSymbolSearchProvider(),
  };
}
