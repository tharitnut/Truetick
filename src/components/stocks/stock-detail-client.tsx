'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PriceChart } from '@/components/charts/price-chart';
import type { MarketSession } from '@/server/lib/time';
import type { HistoryRange, HistoryResult } from '@/server/services/history';
import type { QuoteResult } from '@/server/services/quotes';

export interface StockDetailPayload {
  symbol: {
    id: number;
    market: 'US';
    ticker: string;
    name: string;
    exchange: string;
    currency: 'USD';
  };
  isFollowed: boolean;
  quote: QuoteResult | null;
  quoteError: string | null;
  history: HistoryResult | null;
  historyError: string | null;
  marketStatus: {
    session: MarketSession;
    nextOpenLabel: string | null;
  };
}

const RANGES: HistoryRange[] = ['1M', '3M', '6M', '1Y'];

function formatRelativeAge(iso: string): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const hours = Math.floor(diffMin / 60);
  return `${hours}h ago`;
}

function formatLocalTimestamp(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(iso));
}

function formatDelayText(delayMinutes: number | null, session: MarketSession): string {
  if (session === 'closed') return 'closed';
  if (delayMinutes === null) return 'end of day';
  if (delayMinutes === 0) return 'real-time';
  return `delayed ${delayMinutes} min`;
}

export function StockDetailClient({ initialData }: { initialData: StockDetailPayload }) {
  const queryClient = useQueryClient();
  const [range, setRange] = useState<HistoryRange>('3M');
  const { symbol } = initialData;

  const detailQuery = useQuery({
    queryKey: ['stock-detail', symbol.market, symbol.ticker, range],
    queryFn: async (): Promise<StockDetailPayload> => {
      const res = await fetch(
        `/api/stocks/${symbol.market}/${encodeURIComponent(symbol.ticker)}?range=${range}`
      );
      if (!res.ok) {
        throw new Error('Could not load stock data');
      }
      return (await res.json()) as StockDetailPayload;
    },
    initialData: range === '3M' ? initialData : undefined,
  });

  const retryRefresh = useMutation({
    mutationFn: async () => {
      const res = await fetch(
        `/api/stocks/${symbol.market}/${encodeURIComponent(symbol.ticker)}?range=${range}&refresh=1`
      );
      if (!res.ok) {
        throw new Error('Refresh failed');
      }
      return (await res.json()) as StockDetailPayload;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(['stock-detail', symbol.market, symbol.ticker, range], data);
    },
  });

  const toggleFollow = useMutation({
    mutationFn: async (currentlyFollowed: boolean) => {
      if (currentlyFollowed) {
        const res = await fetch(`/api/watchlist/${symbol.id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Could not unfollow');
        return false;
      }
      const res = await fetch('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ market: symbol.market, ticker: symbol.ticker }),
      });
      if (!res.ok) throw new Error('Could not follow');
      return true;
    },
    onSuccess: (nextFollowed) => {
      queryClient.setQueryData<StockDetailPayload>(
        ['stock-detail', symbol.market, symbol.ticker, range],
        (old) => (old ? { ...old, isFollowed: nextFollowed } : old)
      );
    },
  });

  const data = detailQuery.data ?? initialData;
  const quote = data.quote;
  const history = data.history;

  const isNegative = quote?.change.startsWith('-') ?? false;
  const isZero = quote?.change === '0' || quote?.change === '0.00';
  const arrow = isZero ? '•' : isNegative ? '▼' : '▲';
  const sign = isNegative || isZero ? '' : '+';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/watchlist" className="text-xs text-emerald-400 hover:underline">
            ← Back to Watchlist
          </Link>
          <div className="mt-2 flex items-center gap-3">
            <h1 className="text-3xl font-bold text-white">{symbol.ticker}</h1>
            <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-200">
              {symbol.market} · {symbol.exchange} · {symbol.currency}
            </span>
          </div>
          <p className="text-sm text-slate-400">{symbol.name}</p>
        </div>

        <button
          type="button"
          disabled={toggleFollow.isPending}
          onClick={() => toggleFollow.mutate(data.isFollowed)}
          className={`rounded-lg px-4 py-2 text-sm font-semibold ${
            data.isFollowed
              ? 'border border-slate-700 bg-slate-900 text-slate-200 hover:border-rose-500 hover:text-rose-300'
              : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
          }`}
        >
          {data.isFollowed ? 'Following (Unfollow)' : 'Follow'}
        </button>
      </div>

      {/* Price block */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
        {quote ? (
          <>
            <div className="flex flex-wrap items-baseline gap-4">
              <span className="font-mono text-3xl font-bold text-white">
                {quote.price} {quote.currency}
              </span>
              <span
                className={`font-mono text-sm font-semibold ${
                  isZero
                    ? 'text-slate-300'
                    : isNegative
                      ? 'text-rose-400'
                      : 'text-emerald-400'
                }`}
              >
                {arrow} {sign}
                {quote.change} ({sign}
                {quote.changePct}%)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
              <span>
                As of {formatLocalTimestamp(quote.asOf)},{' '}
                {formatDelayText(quote.delayMinutes, quote.session)}, source {quote.source}
              </span>
              <span>
                ·{' '}
                {data.marketStatus.session === 'open'
                  ? 'Market Open'
                  : `Market Closed${data.marketStatus.nextOpenLabel ? ` · opens ${data.marketStatus.nextOpenLabel}` : ''}`}
              </span>
            </div>

            {quote.stale && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200"
              >
                <span>
                  Last updated {formatRelativeAge(quote.fetchedAt)} — could not refresh (
                  {quote.error ?? 'provider error'})
                </span>
                <button
                  type="button"
                  onClick={() => retryRefresh.mutate()}
                  disabled={retryRefresh.isPending}
                  className="rounded bg-amber-500/20 px-2.5 py-1 font-medium text-amber-100 hover:bg-amber-500/30"
                >
                  Retry
                </button>
              </div>
            )}
          </>
        ) : (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-sm text-rose-200"
          >
            <span>Could not load quote: {data.quoteError ?? 'Provider unavailable'}</span>
            <button
              type="button"
              onClick={() => retryRefresh.mutate()}
              disabled={retryRefresh.isPending}
              className="rounded bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      {/* Range selector + Chart */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Price History</h2>
          <div className="flex gap-1.5" role="group" aria-label="Chart range">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-md px-3 py-1 text-xs font-semibold ${
                  range === r
                    ? 'bg-emerald-500 text-slate-950'
                    : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {detailQuery.isLoading ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
            Loading chart...
          </div>
        ) : history ? (
          <>
            {history.stale && (
              <div
                role="status"
                className="flex items-center justify-between rounded-md border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200"
              >
                <span>Showing stored candles — could not refresh ({history.error})</span>
                <button
                  type="button"
                  onClick={() => retryRefresh.mutate()}
                  className="rounded bg-amber-500/20 px-2.5 py-1 font-medium text-amber-100"
                >
                  Retry
                </button>
              </div>
            )}
            <PriceChart
              ticker={symbol.ticker}
              currency={symbol.currency}
              candles={history.candles}
              adjusted={history.adjusted}
            />
          </>
        ) : (
          <div
            role="alert"
            className="flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-950/30 p-6 text-sm text-rose-200"
          >
            <span>Could not load chart history: {data.historyError ?? 'Provider unavailable'}</span>
            <button
              type="button"
              onClick={() => retryRefresh.mutate()}
              className="rounded bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      {/* Key Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <div className="text-xs uppercase text-slate-400">52-Week Range</div>
          <div className="mt-1 font-mono text-base font-semibold text-white">
            {history?.low52w && history?.high52w
              ? `${history.low52w} – ${history.high52w} ${symbol.currency}`
              : 'Unavailable'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <div className="text-xs uppercase text-slate-400">Latest Daily Volume</div>
          <div className="mt-1 font-mono text-base font-semibold text-white">
            {history?.latestVolume != null ? history.latestVolume.toLocaleString() : 'Unavailable'}
          </div>
        </div>
      </div>
    </div>
  );
}
