import { describe, expect, it } from 'vitest';
import type { IndicatorsSummary } from './indicators';
import { evaluateSignalRules } from './signals';

function makeSummary(overrides: Partial<IndicatorsSummary> = {}): IndicatorsSummary {
  return {
    seriesLength: 252,
    asOf: '2026-12-18',
    latestClose: 120,
    sma20: { value: 118, asOf: '2026-12-18' },
    sma50: { value: 110, asOf: '2026-12-18' },
    sma200: { value: 100, asOf: '2026-12-18' },
    ema12: { value: 119, asOf: '2026-12-18' },
    ema26: { value: 115, asOf: '2026-12-18' },
    rsi14: { value: 55, asOf: '2026-12-18' },
    range52w: {
      value: { low: 80, high: 130, positionPct: 80, daysUsed: 252 },
      asOf: '2026-12-18',
    },
    volatility30d: { value: 24.5, asOf: '2026-12-18' },
    volumeRatio20d: { value: 1.0, asOf: '2026-12-18' },
    returns: {
      w1: { pct: 2.1, startDate: '2026-12-11' },
      m1: { pct: 5.4, startDate: '2026-11-18' },
      m3: { pct: 12.0, startDate: '2026-09-18' },
      ytd: { pct: 20.0, startDate: '2025-12-31' },
    },
    ...overrides,
  };
}

describe('deterministic rule-based signals', () => {
  it('1. bullish alignment with neutral RSI and full history', () => {
    const signals = evaluateSignalRules(makeSummary());
    expect(signals.map((s) => s.ruleId)).toEqual([
      'data_sufficiency_full',
      'price_above_sma50',
      'sma20_above_sma50',
      'rsi_neutral',
      'range_52w',
    ]);
    expect(signals[1].text).toBe('Price (120.00) is above its 50-day average (110.00).');
  });

  it('2. bearish alignment with RSI < 30 and elevated volume', () => {
    const signals = evaluateSignalRules(
      makeSummary({
        latestClose: 90,
        sma20: { value: 95, asOf: '2026-12-18' },
        sma50: { value: 110, asOf: '2026-12-18' },
        rsi14: { value: 24.3, asOf: '2026-12-18' },
        volumeRatio20d: { value: 1.85, asOf: '2026-12-18' },
      })
    );
    expect(signals.map((s) => s.ruleId)).toEqual([
      'data_sufficiency_full',
      'price_below_sma50',
      'sma20_below_sma50',
      'rsi_low',
      'range_52w',
      'volume_elevated',
    ]);
  });

  it('3. overheated RSI > 70 and quiet volume', () => {
    const signals = evaluateSignalRules(
      makeSummary({
        rsi14: { value: 76.2, asOf: '2026-12-18' },
        volumeRatio20d: { value: 0.55, asOf: '2026-12-18' },
      })
    );
    expect(signals.some((s) => s.ruleId === 'rsi_high')).toBe(true);
    expect(signals.some((s) => s.ruleId === 'volume_quiet')).toBe(true);
  });

  it('4. partial history reports missing 200-day SMA', () => {
    const signals = evaluateSignalRules(
      makeSummary({
        seriesLength: 62,
        sma200: { value: null, asOf: '2026-12-18', reason: 'Need 200' },
      })
    );
    expect(signals[0].ruleId).toBe('data_sufficiency_partial');
    expect(signals[0].text).toContain('62 trading days');
    expect(signals[0].text).toContain('200-day');
  });

  it('5. empty history emits empty sufficiency statement without advice wording', () => {
    const signals = evaluateSignalRules(makeSummary({ seriesLength: 0 }));
    expect(signals).toHaveLength(1);
    expect(signals[0].ruleId).toBe('data_sufficiency_empty');
  });
});
