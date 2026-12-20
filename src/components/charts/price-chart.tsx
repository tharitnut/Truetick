'use client';

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { NormalizedCandle } from '@/server/providers/types';

interface PriceChartProps {
  ticker: string;
  currency: string;
  candles: NormalizedCandle[];
  adjusted: boolean;
}

export function PriceChart({ ticker, currency, candles, adjusted }: PriceChartProps) {
  if (candles.length === 0) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
        No historical candle data available for this range.
      </div>
    );
  }

  // Convert decimal strings to numbers only for chart plotting
  const chartData = candles.map((c) => ({
    date: c.date,
    close: Number(c.close),
    closeStr: c.close,
  }));

  let minCandle = candles[0];
  let maxCandle = candles[0];
  for (const c of candles) {
    if (Number(c.close) < Number(minCandle.close)) minCandle = c;
    if (Number(c.close) > Number(maxCandle.close)) maxCandle = c;
  }

  const first = candles[0];
  const last = candles[candles.length - 1];
  const periodSummary = `${ticker} closed at ${last.close} ${currency} on ${last.date}, starting from ${first.close} ${currency} on ${first.date}. Period low ${minCandle.close} ${currency} (${minCandle.date}), period high ${maxCandle.close} ${currency} (${maxCandle.date}).`;

  return (
    <figure className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
      <div className="h-72 w-full" aria-label={`Price chart for ${ticker}`} role="img">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis
              dataKey="date"
              tick={{ fill: '#94a3b8', fontSize: 11 }}
              minTickGap={28}
            />
            <YAxis
              domain={['auto', 'auto']}
              tick={{ fill: '#94a3b8', fontSize: 11 }}
              width={64}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0f172a',
                borderColor: '#334155',
                borderRadius: '8px',
                fontSize: '12px',
              }}
              formatter={(value) => [`${String(value)} ${currency}`, 'Close']}
            />
            <Area
              type="monotone"
              dataKey="close"
              stroke="#10b981"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#priceFill)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <figcaption className="flex flex-col gap-1 border-t border-slate-800 pt-3 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
        <span>{periodSummary}</span>
        <span className="shrink-0 text-slate-500">
          {adjusted ? 'Split-adjusted daily close' : 'Unadjusted daily close'} · {last.source}
        </span>
      </figcaption>
    </figure>
  );
}
