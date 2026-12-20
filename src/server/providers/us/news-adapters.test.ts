import { describe, expect, it } from 'vitest';
import finnhubNewsFixture from '../../../../tests/fixtures/finnhub-news.json';
import secFixture from '../../../../tests/fixtures/sec-edgar-submissions.json';
import { ProviderError, normalizedNewsItemSchema } from '../types';
import { parseFinnhubNewsResponse } from './finnhub-news';
import { parseSecSubmissionsResponse } from './sec-edgar';

describe('US news provider adapters (fixtures)', () => {
  it('parses SEC EDGAR submissions fixture into Tier A items with sec.gov links', () => {
    const items = parseSecSubmissionsResponse(secFixture, 'AAPL');
    expect(items).toHaveLength(2);
    expect(items[0].tier).toBe('A');
    expect(items[0].sourceName).toBe('SEC EDGAR');
    expect(items[0].title).toBe('8-K — Current report');
    expect(items[0].url).toBe(
      'https://www.sec.gov/Archives/edgar/data/320193/000032019326000101/0000320193-26-000101-index.htm'
    );
    expect(items[0].matchBasis).toBe('sec_edgar_issuer_cik:0000320193');
    for (const item of items) {
      expect(() => normalizedNewsItemSchema.parse(item)).not.toThrow();
    }
  });

  it('parses Finnhub company-news fixture into Tier B items with verbatim headlines', () => {
    const items = parseFinnhubNewsResponse(finnhubNewsFixture, 'AAPL');
    expect(items).toHaveLength(2);
    expect(items[0].tier).toBe('B');
    expect(items[0].sourceName).toBe('Reuters');
    expect(items[0].title).toBe('Apple reports holiday quarter hardware demand');
    expect(items[0].matchBasis).toBe('finnhub_company_news:AAPL');
    for (const item of items) {
      expect(() => normalizedNewsItemSchema.parse(item)).not.toThrow();
    }
  });

  it('rejects malformed SEC EDGAR and Finnhub news responses with PARSE_ERROR', () => {
    expect(() => parseSecSubmissionsResponse({ bad: true }, 'AAPL')).toThrowError(ProviderError);
    expect(() => parseFinnhubNewsResponse({ bad: true }, 'AAPL')).toThrowError(ProviderError);
  });
});
