import type { IndicatorsSummary } from './indicators';

export interface SignalStatement {
  ruleId: string;
  text: string;
}

interface SignalRule {
  id: string;
  condition: (s: IndicatorsSummary) => boolean;
  format: (s: IndicatorsSummary) => string;
}

function fmt(n: number, decimals = 2): string {
  return n.toFixed(decimals);
}

const SIGNAL_RULES: SignalRule[] = [
  {
    id: 'data_sufficiency_full',
    condition: (s) => s.seriesLength >= 200,
    format: (s) =>
      `${s.seriesLength} trading days of history available; 20-, 50-, and 200-day averages computed.`,
  },
  {
    id: 'data_sufficiency_partial',
    condition: (s) => s.seriesLength > 0 && s.seriesLength < 200,
    format: (s) => {
      const missing: string[] = [];
      if (s.sma20.value === null) missing.push('20-day');
      if (s.sma50.value === null) missing.push('50-day');
      if (s.sma200.value === null) missing.push('200-day');
      return `Only ${s.seriesLength} trading days of history available; ${missing.join(', ')} average not computed.`;
    },
  },
  {
    id: 'price_above_sma50',
    condition: (s) =>
      s.latestClose !== null && s.sma50.value !== null && s.latestClose > s.sma50.value,
    format: (s) =>
      `Price (${fmt(s.latestClose!)}) is above its 50-day average (${fmt(s.sma50.value!)}).`,
  },
  {
    id: 'price_below_sma50',
    condition: (s) =>
      s.latestClose !== null && s.sma50.value !== null && s.latestClose < s.sma50.value,
    format: (s) =>
      `Price (${fmt(s.latestClose!)}) is below its 50-day average (${fmt(s.sma50.value!)}).`,
  },
  {
    id: 'sma20_above_sma50',
    condition: (s) =>
      s.sma20.value !== null && s.sma50.value !== null && s.sma20.value > s.sma50.value,
    format: (s) =>
      `20-day average (${fmt(s.sma20.value!)}) is above the 50-day average (${fmt(s.sma50.value!)}).`,
  },
  {
    id: 'sma20_below_sma50',
    condition: (s) =>
      s.sma20.value !== null && s.sma50.value !== null && s.sma20.value < s.sma50.value,
    format: (s) =>
      `20-day average (${fmt(s.sma20.value!)}) is below the 50-day average (${fmt(s.sma50.value!)}).`,
  },
  {
    id: 'rsi_high',
    condition: (s) => s.rsi14.value !== null && s.rsi14.value > 70,
    format: (s) =>
      `14-day RSI (${fmt(s.rsi14.value!, 1)}) is above 70, indicating strong recent upward momentum.`,
  },
  {
    id: 'rsi_low',
    condition: (s) => s.rsi14.value !== null && s.rsi14.value < 30,
    format: (s) =>
      `14-day RSI (${fmt(s.rsi14.value!, 1)}) is below 30, indicating strong recent downward momentum.`,
  },
  {
    id: 'rsi_neutral',
    condition: (s) =>
      s.rsi14.value !== null && s.rsi14.value >= 30 && s.rsi14.value <= 70,
    format: (s) =>
      `14-day RSI (${fmt(s.rsi14.value!, 1)}) is within the 30–70 neutral band.`,
  },
  {
    id: 'range_52w',
    condition: (s) => s.range52w.value !== null && s.latestClose !== null,
    format: (s) =>
      `Price (${fmt(s.latestClose!)}) sits at ${fmt(s.range52w.value!.positionPct, 1)}% of its ${s.range52w.value!.daysUsed}-day range (${fmt(s.range52w.value!.low)}–${fmt(s.range52w.value!.high)}).`,
  },
  {
    id: 'volume_elevated',
    condition: (s) => s.volumeRatio20d.value !== null && s.volumeRatio20d.value >= 1.5,
    format: (s) =>
      `Latest volume is ${fmt(s.volumeRatio20d.value!, 2)}x the 20-day average.`,
  },
  {
    id: 'volume_quiet',
    condition: (s) => s.volumeRatio20d.value !== null && s.volumeRatio20d.value <= 0.7,
    format: (s) =>
      `Latest volume is ${fmt(s.volumeRatio20d.value!, 2)}x the 20-day average.`,
  },
];

export function evaluateSignalRules(summary: IndicatorsSummary): SignalStatement[] {
  if (summary.seriesLength === 0) {
    return [
      {
        ruleId: 'data_sufficiency_empty',
        text: 'No daily price history available; indicators were not computed.',
      },
    ];
  }

  return SIGNAL_RULES.filter((rule) => rule.condition(summary)).map((rule) => ({
    ruleId: rule.id,
    text: rule.format(summary),
  }));
}
