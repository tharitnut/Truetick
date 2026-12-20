import { describe, expect, it } from 'vitest';
import reference from '../../../tests/fixtures/indicators-reference.json';
import {
  computeAllIndicators,
  rsiWilder,
  sma,
  volumeRatio,
  type CandleInput,
} from './indicators';

describe('technical indicators vs reference & edge cases', () => {
  it('matches 300-day reference fixture within 1e-6 tolerance', () => {
    const summary = computeAllIndicators(reference.candles as CandleInput[]);
    const exp = reference.expected;

    expect(summary.seriesLength).toBe(300);
    expect(summary.asOf).toBe(exp.asOf);
    expect(summary.sma20.value).toBeCloseTo(exp.sma20, 6);
    expect(summary.sma50.value).toBeCloseTo(exp.sma50, 6);
    expect(summary.sma200.value).toBeCloseTo(exp.sma200, 6);
    expect(summary.ema12.value).toBeCloseTo(exp.ema12, 6);
    expect(summary.ema26.value).toBeCloseTo(exp.ema26, 6);
    expect(summary.rsi14.value).toBeCloseTo(exp.rsi14, 6);
    expect(summary.range52w.value?.low).toBeCloseTo(exp.range52w.low, 6);
    expect(summary.range52w.value?.high).toBeCloseTo(exp.range52w.high, 6);
    expect(summary.range52w.value?.positionPct).toBeCloseTo(exp.range52w.positionPct, 6);
    expect(summary.volatility30d.value).toBeCloseTo(exp.volatility30d, 6);
    expect(summary.volumeRatio20d.value).toBeCloseTo(exp.volumeRatio20d, 6);
    expect(summary.returns.w1.pct).toBeCloseTo(exp.returns.w1, 6);
    expect(summary.returns.m1.pct).toBeCloseTo(exp.returns.m1, 6);
    expect(summary.returns.m3.pct).toBeCloseTo(exp.returns.m3, 6);
  });

  it('returns neutral 50 for RSI on a flat series', () => {
    const flat = Array.from({ length: 20 }, () => 100);
    expect(rsiWilder(flat, 14).value).toBe(50);
  });

  it('returns null with a reason when series is shorter than the window', () => {
    const shortSma = sma([10, 11, 12], 20, '2026-12-18');
    expect(shortSma.value).toBeNull();
    expect(shortSma.reason).toContain('20');

    const shortRsi = rsiWilder([10, 11, 12], 14);
    expect(shortRsi.value).toBeNull();
    expect(shortRsi.reason).toContain('15');
  });

  it('returns null with a reason when 20-day average volume is zero', () => {
    const zeroVols = Array.from({ length: 20 }, () => 0);
    const res = volumeRatio(zeroVols, 20);
    expect(res.value).toBeNull();
    expect(res.reason).toContain('zero');
  });
});
