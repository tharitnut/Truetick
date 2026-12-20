/**
 * Deterministic technical indicators (Layer 1).
 *
 * Numeric convention:
 * Inputs arrive as decimal strings from PostgreSQL/providers. We convert to IEEE-754
 * `number` ONLY inside these pure statistical functions (documented exception in AGENTS.md),
 * and return `null` with a human-readable `reason` whenever data is insufficient.
 */

export interface CandleInput {
  date: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: number;
}

export interface IndicatorValue<T = number> {
  value: T | null;
  asOf: string | null;
  reason?: string;
}

export interface Range52WValue {
  low: number;
  high: number;
  positionPct: number;
  daysUsed: number;
}

export interface PeriodReturnValue {
  pct: number | null;
  startDate: string | null;
  reason?: string;
}

export interface IndicatorsSummary {
  seriesLength: number;
  asOf: string | null;
  latestClose: number | null;
  sma20: IndicatorValue;
  sma50: IndicatorValue;
  sma200: IndicatorValue;
  ema12: IndicatorValue;
  ema26: IndicatorValue;
  rsi14: IndicatorValue;
  range52w: IndicatorValue<Range52WValue>;
  volatility30d: IndicatorValue;
  volumeRatio20d: IndicatorValue;
  returns: {
    w1: PeriodReturnValue;
    m1: PeriodReturnValue;
    m3: PeriodReturnValue;
    ytd: PeriodReturnValue;
  };
}

function toNumbers(candles: CandleInput[]): {
  dates: string[];
  closes: number[];
  highs: number[];
  lows: number[];
  volumes: number[];
} {
  const dates: string[] = [];
  const closes: number[] = [];
  const highs: number[] = [];
  const lows: number[] = [];
  const volumes: number[] = [];

  for (const c of candles) {
    const close = Number(c.close);
    const high = Number(c.high);
    const low = Number(c.low);
    if (!Number.isFinite(close) || !Number.isFinite(high) || !Number.isFinite(low)) {
      continue;
    }
    dates.push(c.date);
    closes.push(close);
    highs.push(high);
    lows.push(low);
    volumes.push(c.volume);
  }

  return { dates, closes, highs, lows, volumes };
}

export function sma(closes: number[], period: number, asOf: string | null = null): IndicatorValue {
  if (closes.length < period || period <= 0) {
    return {
      value: null,
      asOf,
      reason: `Need at least ${period} trading days (only ${closes.length} available)`,
    };
  }
  const slice = closes.slice(closes.length - period);
  const sum = slice.reduce((acc, v) => acc + v, 0);
  return { value: sum / period, asOf };
}

export function ema(closes: number[], period: number, asOf: string | null = null): IndicatorValue {
  if (closes.length < period || period <= 0) {
    return {
      value: null,
      asOf,
      reason: `Need at least ${period} trading days (only ${closes.length} available)`,
    };
  }

  const k = 2 / (period + 1);
  let current = closes.slice(0, period).reduce((acc, v) => acc + v, 0) / period;
  for (let i = period; i < closes.length; i++) {
    current = closes[i] * k + current * (1 - k);
  }
  return { value: current, asOf };
}

/**
 * Wilder's RSI (14-period default).
 * Edge case: flat series (avgGain === 0 && avgLoss === 0) returns 50 (neutral).
 */
export function rsiWilder(
  closes: number[],
  period: number = 14,
  asOf: string | null = null
): IndicatorValue {
  if (closes.length < period + 1) {
    return {
      value: null,
      asOf,
      reason: `Need at least ${period + 1} trading days for RSI(${period}) (only ${closes.length} available)`,
    };
  }

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff > 0) gainSum += diff;
    else if (diff < 0) lossSum += -diff;
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }

  if (avgGain === 0 && avgLoss === 0) {
    return { value: 50, asOf };
  }
  if (avgLoss === 0) {
    return { value: 100, asOf };
  }
  const rs = avgGain / avgLoss;
  return { value: 100 - 100 / (1 + rs), asOf };
}

export function rangePosition52w(
  highs: number[],
  lows: number[],
  closes: number[],
  asOf: string | null = null
): IndicatorValue<Range52WValue> {
  if (closes.length < 2) {
    return {
      value: null,
      asOf,
      reason: 'Need at least 2 trading days for range calculation',
    };
  }

  const window = Math.min(252, closes.length);
  const start = closes.length - window;
  let high = -Infinity;
  let low = Infinity;
  for (let i = start; i < closes.length; i++) {
    if (highs[i] > high) high = highs[i];
    if (lows[i] < low) low = lows[i];
  }

  const lastClose = closes[closes.length - 1];
  const span = high - low;
  const positionPct = span === 0 ? 50 : ((lastClose - low) / span) * 100;

  return {
    value: {
      low,
      high,
      positionPct,
      daysUsed: window,
    },
    asOf,
  };
}

/**
 * 30-day annualized volatility: sample standard deviation (ddof = 1) of daily log returns
 * multiplied by sqrt(252). Requires at least `period + 1` closes.
 */
export function annualizedVolatility(
  closes: number[],
  period: number = 30,
  asOf: string | null = null
): IndicatorValue {
  if (closes.length < period + 1) {
    return {
      value: null,
      asOf,
      reason: `Need at least ${period + 1} trading days for ${period}d volatility (only ${closes.length} available)`,
    };
  }

  const logReturns: number[] = [];
  const startIdx = closes.length - period;
  for (let i = startIdx; i < closes.length; i++) {
    if (closes[i - 1] <= 0 || closes[i] <= 0) {
      return { value: null, asOf, reason: 'Non-positive price encountered in return window' };
    }
    logReturns.push(Math.log(closes[i] / closes[i - 1]));
  }

  const mean = logReturns.reduce((acc, r) => acc + r, 0) / logReturns.length;
  const sqDiffSum = logReturns.reduce((acc, r) => acc + (r - mean) ** 2, 0);
  const sampleVar = sqDiffSum / (logReturns.length - 1);
  return {
    value: Math.sqrt(sampleVar) * Math.sqrt(252) * 100, // expressed as annualized %
    asOf,
  };
}

export function volumeRatio(
  volumes: number[],
  period: number = 20,
  asOf: string | null = null
): IndicatorValue {
  if (volumes.length < period) {
    return {
      value: null,
      asOf,
      reason: `Need at least ${period} trading days for volume ratio (only ${volumes.length} available)`,
    };
  }

  const slice = volumes.slice(volumes.length - period);
  const avg = slice.reduce((acc, v) => acc + v, 0) / period;
  if (avg === 0) {
    return {
      value: null,
      asOf,
      reason: `${period}-day average volume is zero`,
    };
  }

  return {
    value: volumes[volumes.length - 1] / avg,
    asOf,
  };
}

export function periodReturnByOffset(
  dates: string[],
  closes: number[],
  tradingDaysBack: number
): PeriodReturnValue {
  if (closes.length <= tradingDaysBack) {
    return {
      pct: null,
      startDate: null,
      reason: `Need at least ${tradingDaysBack + 1} trading days (only ${closes.length} available)`,
    };
  }
  const baseIdx = closes.length - 1 - tradingDaysBack;
  const base = closes[baseIdx];
  const last = closes[closes.length - 1];
  if (base <= 0) {
    return { pct: null, startDate: dates[baseIdx], reason: 'Base price is zero' };
  }
  return {
    pct: ((last - base) / base) * 100,
    startDate: dates[baseIdx],
  };
}

export function ytdReturn(dates: string[], closes: number[]): PeriodReturnValue {
  if (closes.length < 2) {
    return { pct: null, startDate: null, reason: 'Need at least 2 trading days for YTD return' };
  }

  const currentYear = dates[dates.length - 1].slice(0, 4);
  // Prefer the last close of the previous calendar year; otherwise first candle of current year
  let baseIdx = -1;
  for (let i = dates.length - 1; i >= 0; i--) {
    if (dates[i].slice(0, 4) < currentYear) {
      baseIdx = i;
      break;
    }
  }
  if (baseIdx === -1) {
    baseIdx = dates.findIndex((d) => d.slice(0, 4) === currentYear);
  }
  if (baseIdx === -1 || baseIdx === closes.length - 1) {
    return { pct: null, startDate: null, reason: 'Insufficient history for YTD return' };
  }

  const base = closes[baseIdx];
  const last = closes[closes.length - 1];
  if (base <= 0) {
    return { pct: null, startDate: dates[baseIdx], reason: 'Base price is zero' };
  }

  return {
    pct: ((last - base) / base) * 100,
    startDate: dates[baseIdx],
  };
}

export function computeAllIndicators(candles: CandleInput[]): IndicatorsSummary {
  const { dates, closes, highs, lows, volumes } = toNumbers(candles);
  const asOf = dates.length > 0 ? dates[dates.length - 1] : null;
  const latestClose = closes.length > 0 ? closes[closes.length - 1] : null;

  return {
    seriesLength: closes.length,
    asOf,
    latestClose,
    sma20: sma(closes, 20, asOf),
    sma50: sma(closes, 50, asOf),
    sma200: sma(closes, 200, asOf),
    ema12: ema(closes, 12, asOf),
    ema26: ema(closes, 26, asOf),
    rsi14: rsiWilder(closes, 14, asOf),
    range52w: rangePosition52w(highs, lows, closes, asOf),
    volatility30d: annualizedVolatility(closes, 30, asOf),
    volumeRatio20d: volumeRatio(volumes, 20, asOf),
    returns: {
      w1: periodReturnByOffset(dates, closes, 5),
      m1: periodReturnByOffset(dates, closes, 21),
      m3: periodReturnByOffset(dates, closes, 63),
      ytd: ytdReturn(dates, closes),
    },
  };
}
