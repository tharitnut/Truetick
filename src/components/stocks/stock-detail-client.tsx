'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { AnalysisPanel } from '@/components/analysis/analysis-panel';
import { PriceChart } from '@/components/charts/price-chart';
import { NewsList } from '@/components/news/news-list';
import { formatFixed } from '@/lib/format';
import type { MarketSession } from '@/server/lib/time';
import type { AnalysisView } from '@/server/services/analysis';
import type { HistoryRange, HistoryResult } from '@/server/services/history';
import type { NewsItemView, SourceStatusView } from '@/server/services/news';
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
  news: {
    items: NewsItemView[];
    sourceStatuses: SourceStatusView[];
  };
  analysis: AnalysisView;
  marketStatus: {
    session: MarketSession;
    nextOpenIso: string | null;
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
  const [activeTab, setActiveTab] = useState<'overview' | 'news' | 'analysis'>('overview');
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
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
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
  const changePillClass = isZero
    ? 'border-white/[0.08] bg-white/[0.03] text-slate-300'
    : isNegative
      ? 'border-rose-500/25 bg-rose-500/10 text-rose-300'
      : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300';

  return (
    <div className="space-y-6">
      {detailQuery.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-950/30 px-4 py-2.5 text-xs text-rose-200"
        >
          <span>Could not refresh {range} stock data. Showing last loaded view.</span>
          <button
            type="button"
            onClick={() => void detailQuery.refetch()}
            disabled={detailQuery.isFetching}
            className="cursor-pointer rounded-md border border-rose-400/40 px-2.5 py-1 font-medium text-rose-100 hover:bg-rose-500/20 disabled:opacity-50"
          >
            {detailQuery.isFetching ? 'Retrying...' : 'Retry'}
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/watchlist"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 transition-colors hover:text-slate-100"
          >
            <span aria-hidden="true">←</span> Back to Watchlist
          </Link>
          <div className="mt-2 flex flex-wrap items-baseline gap-3">
            <h1 className="font-mono text-2xl font-semibold tracking-tight text-slate-100 sm:text-3xl">
              {symbol.ticker}
            </h1>
            <span className="font-mono text-xs text-slate-400">
              {symbol.market} · {symbol.exchange} · {symbol.currency}
            </span>
          </div>
          <p className="mt-0.5 text-sm text-slate-400">{symbol.name}</p>
        </div>

        <button
          type="button"
          disabled={toggleFollow.isPending}
          onClick={() => toggleFollow.mutate(data.isFollowed)}
          className={`cursor-pointer rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
            data.isFollowed
              ? 'border border-white/[0.1] bg-[#101319] text-slate-200 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300'
              : 'bg-slate-100 text-slate-950 hover:bg-white'
          }`}
        >
          {data.isFollowed ? 'Following (Unfollow)' : 'Follow'}
        </button>
      </div>

      {/* Price block */}
      <div className="rounded-xl border border-white/[0.08] bg-[#101319] p-6 space-y-3">
        {quote ? (
          <>
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-mono text-3xl font-semibold tracking-tight text-slate-100 tabular-nums sm:text-4xl">
                {formatFixed(quote.price, 2)}{' '}
                <span className="text-base font-normal text-slate-400">{quote.currency}</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-mono text-sm font-medium tabular-nums ${changePillClass}`}
              >
                {arrow} {sign}
                {formatFixed(quote.change, 2)} ({sign}
                {formatFixed(quote.changePct, 2)}%)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-400">
              <span>
                As of <span className="text-slate-200">{formatLocalTimestamp(quote.asOf)}</span> ·{' '}
                {formatDelayText(quote.delayMinutes, quote.session)} · source{' '}
                <span className="text-slate-200">{quote.source}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-300" suppressHydrationWarning>
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    data.marketStatus.session === 'open' ? 'bg-emerald-400' : 'bg-slate-500'
                  }`}
                />
                {data.marketStatus.session === 'open'
                  ? 'Market Open'
                  : `Market Closed${data.marketStatus.nextOpenIso ? ` · opens ${formatLocalTimestamp(data.marketStatus.nextOpenIso)}` : ''}`}
              </span>
              <span aria-live="polite" className="font-mono text-slate-400">
                · {detailQuery.isFetching ? 'Updating…' : 'Auto 30s'}
              </span>
            </div>

            {quote.stale && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-950/30 px-3.5 py-2 text-xs text-amber-200"
              >
                <span>
                  Last updated {formatRelativeAge(quote.fetchedAt)} — could not refresh (
                  {quote.error ?? 'provider error'})
                </span>
                <button
                  type="button"
                  onClick={() => retryRefresh.mutate()}
                  disabled={retryRefresh.isPending}
                  className="cursor-pointer rounded-md bg-amber-500/20 px-2.5 py-1 font-medium text-amber-100 transition-colors hover:bg-amber-500/30"
                >
                  Retry
                </button>
              </div>
            )}
          </>
        ) : (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-500/30 bg-rose-950/30 px-4 py-3 text-sm text-rose-200"
          >
            <span>Could not load quote: {data.quoteError ?? 'Provider unavailable'}</span>
            <button
              type="button"
              onClick={() => retryRefresh.mutate()}
              disabled={retryRefresh.isPending}
              className="cursor-pointer rounded-lg border border-white/[0.1] bg-[#161a22] px-3 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:bg-white/[0.08]"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Stock sections"
        className="flex gap-1 border-b border-white/[0.08]"
      >
        {(
          [
            { id: 'overview', label: 'Overview & chart' },
            { id: 'news', label: `News & filings (${data.news.items.length})` },
            { id: 'analysis', label: 'Analysis' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`cursor-pointer border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              activeTab === tab.id
                ? 'border-emerald-400 text-slate-100'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <>
          {/* Range selector + Chart */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-medium text-slate-100">Price history</h2>
              <div
                className="inline-flex rounded-lg border border-white/[0.08] bg-[#101319] p-1"
                role="group"
                aria-label="Chart range"
              >
                {RANGES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRange(r)}
                    className={`cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                      range === r
                        ? 'bg-white/[0.1] text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {detailQuery.isLoading ? (
              <div
                aria-busy="true"
                aria-label="Loading price chart"
                className="space-y-3 rounded-xl border border-white/[0.08] bg-[#101319] p-5"
              >
                <div className="h-72 w-full animate-pulse rounded-lg bg-white/[0.04]" />
                <div className="flex items-center justify-between border-t border-white/[0.06] pt-3">
                  <div className="h-3 w-2/3 animate-pulse rounded bg-white/[0.04]" />
                  <div className="h-3 w-28 animate-pulse rounded bg-white/[0.04]" />
                </div>
              </div>
            ) : history ? (
              <>
                {history.stale && (
                  <div
                    role="status"
                    className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-950/30 px-3.5 py-2 text-xs text-amber-200"
                  >
                    <span>Showing stored candles — could not refresh ({history.error})</span>
                    <button
                      type="button"
                      onClick={() => retryRefresh.mutate()}
                      className="cursor-pointer rounded-md bg-amber-500/20 px-2.5 py-1 font-medium text-amber-100 transition-colors hover:bg-amber-500/30"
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
                className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-950/30 p-6 text-sm text-rose-200"
              >
                <span>
                  Could not load chart history: {data.historyError ?? 'Provider unavailable'}
                </span>
                <button
                  type="button"
                  onClick={() => retryRefresh.mutate()}
                  className="cursor-pointer rounded-lg border border-white/[0.1] bg-[#161a22] px-3 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:bg-white/[0.08]"
                >
                  Retry
                </button>
              </div>
            )}
          </div>

          {/* Key Stats */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-white/[0.08] bg-[#101319] p-5">
              <div className="text-xs font-medium text-slate-400">52-week range</div>
              <div className="mt-1.5 font-mono text-lg font-semibold text-slate-100 tabular-nums">
                {history?.low52w && history?.high52w
                  ? `${history.low52w} – ${history.high52w} ${symbol.currency}`
                  : 'Unavailable'}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#101319] p-5">
              <div className="text-xs font-medium text-slate-400">Latest daily volume</div>
              <div className="mt-1.5 font-mono text-lg font-semibold text-slate-100 tabular-nums">
                {history?.latestVolume != null
                  ? history.latestVolume.toLocaleString()
                  : 'Unavailable'}
              </div>
            </div>
          </div>
        </>
      )}

      {activeTab === 'news' && (
        <section className="space-y-3">
          <NewsList
            items={data.news.items}
            sourceStatuses={data.news.sourceStatuses}
            showSymbolChips={false}
          />
        </section>
      )}

      {activeTab === 'analysis' && (
        <AnalysisPanel
          market={symbol.market}
          ticker={symbol.ticker}
          currency={symbol.currency}
          analysis={data.analysis}
        />
      )}
    </div>
  );
}
