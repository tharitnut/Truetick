import { describe, expect, it } from 'vitest';
import finnhubQuoteFixture from '../../../../tests/fixtures/finnhub-quote.json';
import twelveDataFixture from '../../../../tests/fixtures/twelvedata-timeseries.json';
import { ProviderError, normalizedCandleSchema, normalizedQuoteSchema } from '../types';
import { parseFinnhubQuoteResponse } from './finnhub';
import { parseTwelveDataTimeSeries } from './twelvedata';

describe('US provider adapters (fixtures)', () => {
  it('parses a recorded Finnhub quote fixture and validates normalized shape', () => {
    const quote = parseFinnhubQuoteResponse(finnhubQuoteFixture, 'AAPL');
    expect(() => normalizedQuoteSchema.parse(quote)).not.toThrow();
    expect(quote.ticker).toBe('AAPL');
    expect(quote.price).toBe('248.13');
    expect(quote.change).toBe('3.41');
    expect(quote.currency).toBe('USD');
    expect(quote.source).toBe('finnhub');
  });

  it('rejects malformed Finnhub quote responses with PARSE_ERROR', () => {
    expect(() => parseFinnhubQuoteResponse({ unexpected: true }, 'AAPL')).toThrowError(
      ProviderError
    );
    try {
      parseFinnhubQuoteResponse({ unexpected: true }, 'AAPL');
    } catch (err) {
      expect((err as ProviderError).kind).toBe('PARSE_ERROR');
    }
  });

  it('maps Finnhub { c: 0, t: 0 } to NOT_FOUND', () => {
    try {
      parseFinnhubQuoteResponse({ c: 0, d: null, dp: null, t: 0 }, 'NOPE');
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(ProviderError);
      expect((err as ProviderError).kind).toBe('NOT_FOUND');
    }
  });

  it('parses a recorded Twelve Data time_series fixture sorted ascending', () => {
    const candles = parseTwelveDataTimeSeries(twelveDataFixture);
    expect(candles).toHaveLength(2);
    expect(candles[0].date).toBe('2026-12-17');
    expect(candles[1].date).toBe('2026-12-18');
    expect(candles[1].close).toBe('248.1300');
    expect(candles[1].adjusted).toBe(true);
    for (const c of candles) {
      expect(() => normalizedCandleSchema.parse(c)).not.toThrow();
    }
  });

  it('rejects malformed Twelve Data responses and maps rate limit errors', () => {
    try {
      parseTwelveDataTimeSeries({ status: 'ok', values: 'bad' });
      expect.unreachable();
    } catch (err) {
      expect((err as ProviderError).kind).toBe('PARSE_ERROR');
    }

    try {
      parseTwelveDataTimeSeries({ status: 'error', code: 429, message: 'limit exceeded' });
      expect.unreachable();
    } catch (err) {
      expect((err as ProviderError).kind).toBe('RATE_LIMITED');
    }
  });
});
