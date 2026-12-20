'use client';

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import type { AnalysisView, LlmCommentaryView } from '@/server/services/analysis';

interface IndicatorCardData {
  label: string;
  valueText: string | null;
  reason?: string;
  asOf: string | null;
  howToRead: string;
  formula: string;
}

function fmt(n: number | null | undefined, decimals = 2, suffix = ''): string | null {
  if (n === null || n === undefined) return null;
  return `${n.toFixed(decimals)}${suffix}`;
}

export function AnalysisPanel({
  market,
  ticker,
  currency,
  analysis,
}: {
  market: string;
  ticker: string;
  currency: string;
  analysis: AnalysisView;
}) {
  const [commentary, setCommentary] = useState<LlmCommentaryView | null>(analysis.llmCommentary);
  const [llmError, setLlmError] = useState<string | null>(null);

  const generateMutation = useMutation({
    mutationFn: async (): Promise<LlmCommentaryView> => {
      const res = await fetch(
        `/api/stocks/${market}/${encodeURIComponent(ticker)}/commentary`,
        { method: 'POST' }
      );
      const data = (await res.json()) as LlmCommentaryView & { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? 'Could not generate commentary');
      }
      return data;
    },
    onSuccess: (data) => {
      setLlmError(null);
      setCommentary(data);
    },
    onError: (err) => {
      setLlmError(err instanceof Error ? err.message : 'Could not generate commentary');
    },
  });

  const { indicators, signals, source } = analysis;

  const cards: IndicatorCardData[] = [
    {
      label: 'SMA 20',
      valueText: fmt(indicators.sma20.value, 2, ` ${currency}`),
      reason: indicators.sma20.reason,
      asOf: indicators.sma20.asOf,
      howToRead: 'Average close over the last 20 trading days.',
      formula: 'SUM(close_t..close_{t-19}) / 20',
    },
    {
      label: 'SMA 50',
      valueText: fmt(indicators.sma50.value, 2, ` ${currency}`),
      reason: indicators.sma50.reason,
      asOf: indicators.sma50.asOf,
      howToRead: 'Medium-term trend baseline over 50 trading days.',
      formula: 'SUM(close_t..close_{t-49}) / 50',
    },
    {
      label: 'SMA 200',
      valueText: fmt(indicators.sma200.value, 2, ` ${currency}`),
      reason: indicators.sma200.reason,
      asOf: indicators.sma200.asOf,
      howToRead: 'Long-term trend baseline over 200 trading days.',
      formula: 'SUM(close_t..close_{t-199}) / 200',
    },
    {
      label: 'RSI 14 (Wilder)',
      valueText: fmt(indicators.rsi14.value, 1),
      reason: indicators.rsi14.reason,
      asOf: indicators.rsi14.asOf,
      howToRead: 'Above 70 indicates strong recent upward momentum; below 30 indicates strong downward momentum.',
      formula: '100 - 100 / (1 + WilderAvgGain(14) / WilderAvgLoss(14))',
    },
    {
      label: '52-week range position',
      valueText: indicators.range52w.value
        ? `${indicators.range52w.value.positionPct.toFixed(1)}%`
        : null,
      reason: indicators.range52w.reason,
      asOf: indicators.range52w.asOf,
      howToRead: indicators.range52w.value
        ? `Position within ${indicators.range52w.value.low.toFixed(2)}–${indicators.range52w.value.high.toFixed(2)} ${currency}.`
        : 'Where the latest price sits within its 52-week high/low.',
      formula: '(close - min_252d) / (max_252d - min_252d) * 100',
    },
    {
      label: '30-day volatility (annualized)',
      valueText: fmt(indicators.volatility30d.value, 1, '%'),
      reason: indicators.volatility30d.reason,
      asOf: indicators.volatility30d.asOf,
      howToRead: 'Annualized sample standard deviation of daily log returns over 30 trading days.',
      formula: 'stdev_sample(ln(close_t / close_{t-1}), 30) * sqrt(252) * 100',
    },
    {
      label: 'Volume ratio (vs 20d avg)',
      valueText: fmt(indicators.volumeRatio20d.value, 2, 'x'),
      reason: indicators.volumeRatio20d.reason,
      asOf: indicators.volumeRatio20d.asOf,
      howToRead: 'Latest daily volume relative to the 20-day average volume.',
      formula: 'volume_latest / mean(volume_20d)',
    },
    {
      label: 'Period returns (1W / 1M / 3M / YTD)',
      valueText:
        indicators.returns.w1.pct !== null || indicators.returns.ytd.pct !== null
          ? [
              indicators.returns.w1.pct !== null
                ? `1W ${indicators.returns.w1.pct >= 0 ? '+' : ''}${indicators.returns.w1.pct.toFixed(1)}%`
                : '1W —',
              indicators.returns.m1.pct !== null
                ? `1M ${indicators.returns.m1.pct >= 0 ? '+' : ''}${indicators.returns.m1.pct.toFixed(1)}%`
                : '1M —',
              indicators.returns.m3.pct !== null
                ? `3M ${indicators.returns.m3.pct >= 0 ? '+' : ''}${indicators.returns.m3.pct.toFixed(1)}%`
                : '3M —',
              indicators.returns.ytd.pct !== null
                ? `YTD ${indicators.returns.ytd.pct >= 0 ? '+' : ''}${indicators.returns.ytd.pct.toFixed(1)}%`
                : 'YTD —',
            ].join(' · ')
          : null,
      reason: indicators.returns.w1.reason ?? indicators.returns.ytd.reason,
      asOf: indicators.asOf,
      howToRead: 'Percentage change from each period start date to the latest close.',
      formula: '(close_latest - close_start) / close_start * 100',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Disclaimer */}
      <div
        role="note"
        className="rounded-xl border border-amber-500/30 bg-amber-950/20 px-4 py-3 text-xs text-amber-200"
      >
        Informational only, not investment advice. Past prices do not predict future results.
      </div>

      {/* Summary Statements */}
      <section className="rounded-xl border border-white/[0.08] bg-[#101319] p-5 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-medium text-slate-100">Rule-based technical summary</h3>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {indicators.seriesLength} trading days · source {source}
            {indicators.asOf ? ` · as of ${indicators.asOf}` : ''}
          </span>
        </div>
        <ul className="space-y-1.5 text-sm text-slate-300">
          {signals.map((sig) => (
            <li key={sig.ruleId} className="flex items-baseline gap-2">
              <span aria-hidden="true" className="text-slate-500">
                ·
              </span>
              <span>{sig.text}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Indicator Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {cards.map((card) => (
          <div
            key={card.label}
            title={`Formula: ${card.formula}`}
            className="rounded-xl border border-white/[0.08] bg-[#101319] p-5 space-y-2"
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-medium text-slate-400">{card.label}</span>
              {card.asOf && (
                <span className="font-mono text-[11px] text-slate-500">as of {card.asOf}</span>
              )}
            </div>

            {card.valueText ? (
              <div className="font-mono text-lg font-semibold text-slate-100 tabular-nums">
                {card.valueText}
              </div>
            ) : (
              <div className="text-sm font-medium text-slate-400">
                Not enough data
                {card.reason && (
                  <span className="block text-xs font-normal text-slate-500">{card.reason}</span>
                )}
              </div>
            )}

            <p className="text-xs text-slate-400">{card.howToRead}</p>
          </div>
        ))}
      </section>

      {/* Optional Layer 2: LLM Commentary (hidden unless ANTHROPIC_API_KEY is set) */}
      {analysis.llmEnabled && (
        <section className="rounded-xl border border-white/[0.08] bg-[#101319] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-medium text-slate-100">
                AI-generated commentary (not investment advice)
              </h3>
              <p className="text-xs text-slate-500">
                Uses only computed indicator numbers and stored headlines
              </p>
            </div>
            {!commentary && (
              <button
                type="button"
                onClick={() => generateMutation.mutate()}
                disabled={generateMutation.isPending}
                className="cursor-pointer rounded-lg border border-white/[0.1] bg-[#161a22] px-3.5 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {generateMutation.isPending ? 'Generating...' : 'Generate commentary'}
              </button>
            )}
          </div>

          {llmError && (
            <p role="alert" className="text-xs text-rose-300">
              {llmError}
            </p>
          )}

          {commentary && (
            <div className="space-y-3">
              <p className="text-sm leading-relaxed text-slate-200">{commentary.commentary}</p>
              <details className="rounded-lg border border-white/[0.06] bg-[#090b0f] p-3 text-xs text-slate-400">
                <summary className="cursor-pointer font-medium text-slate-300">
                  Data used ({commentary.model})
                </summary>
                <pre className="mt-2 overflow-x-auto font-mono text-[11px] text-slate-400">
                  {JSON.stringify(commentary.inputs, null, 2)}
                </pre>
              </details>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
