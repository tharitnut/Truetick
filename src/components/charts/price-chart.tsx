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
      <div className="rounded-xl border border-white/[0.08] bg-[#101319] p-8 text-center text-sm text-slate-400">
        No historical candle data available for this range
      </div>
    );
  }

  // Convert decimal strings to numbers only for chart plotting
  const chartData = candles.map((c) => ({
    date: c.date,
    close: Number(c.close),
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
    <figure className="space-y-3 rounded-xl border border-white/[0.08] bg-[#101319] p-5">
      <div className="h-72 w-full" aria-label={`Price chart for ${ticker}`} role="img">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="rgba(255,255,255,0.06)"
              vertical={false}
            />
            <XAxis
              dataKey="date"
              tick={{ fill: '#64748b', fontSize: 11 }}
              axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
              tickLine={false}
              minTickGap={32}
            />
            <YAxis
              domain={['auto', 'auto']}
              tick={{ fill: '#64748b', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={64}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#090b0f',
                borderColor: 'rgba(255,255,255,0.12)',
                borderRadius: '8px',
                fontSize: '12px',
              }}
              labelStyle={{ color: '#94a3b8', marginBottom: '4px' }}
              formatter={(value) => [`${String(value)} ${currency}`, 'Close']}
            />
            <Area
              type="monotone"
              dataKey="close"
              stroke="#10b981"
              strokeWidth={1.75}
              fillOpacity={1}
              fill="url(#priceFill)"
              activeDot={{ r: 4, fill: '#34d399', stroke: '#090b0f', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <figcaption className="flex flex-col gap-1 border-t border-white/[0.06] pt-3 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
        <span>{periodSummary}</span>
        <span className="shrink-0 text-slate-500">
          {adjusted ? 'Split-adjusted daily close' : 'Unadjusted daily close'} · {last.source}
        </span>
      </figcaption>
    </figure>
  );
}
