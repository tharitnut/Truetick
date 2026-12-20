'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { NewsItemView, SourceStatusView } from '@/server/services/news';
import { NewsList } from './news-list';

interface FeedPayload {
  items: NewsItemView[];
  total: number;
  page: number;
  pageSize: number;
  sourceStatuses: SourceStatusView[];
}

export function WatchlistNewsClient({
  initialFeed,
  watchedTickers,
}: {
  initialFeed: FeedPayload;
  watchedTickers: string[];
}) {
  const [symbol, setSymbol] = useState('');
  const [tier, setTier] = useState('');
  const [source, setSource] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const hasFilters = Boolean(symbol || tier || source || fromDate || toDate || page > 1);

  const feedQuery = useQuery({
    queryKey: ['watchlist-news', symbol, tier, source, fromDate, toDate, page],
    queryFn: async (): Promise<FeedPayload> => {
      const params = new URLSearchParams();
      if (symbol) params.set('symbol', symbol);
      if (tier) params.set('tier', tier);
      if (source) params.set('source', source);
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      params.set('page', String(page));

      const res = await fetch(`/api/news?${params.toString()}`);
      if (!res.ok) throw new Error('Could not load news feed');
      return (await res.json()) as FeedPayload;
    },
    initialData: hasFilters ? undefined : initialFeed,
  });

  const data = feedQuery.data ?? initialFeed;
  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
          Watchlist news feed
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Verbatim headlines from SEC EDGAR (Official) and Finnhub company news for your followed
          stocks
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/[0.08] bg-[#101319] p-4 sm:grid-cols-5">
        <select
          aria-label="Filter by symbol"
          value={symbol}
          onChange={(e) => {
            setSymbol(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-white/[0.08] bg-[#090b0f] px-3 py-2 text-xs text-slate-100 focus:border-white/25 focus:outline-none"
        >
          <option value="">All symbols</option>
          {watchedTickers.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by tier"
          value={tier}
          onChange={(e) => {
            setTier(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-white/[0.08] bg-[#090b0f] px-3 py-2 text-xs text-slate-100 focus:border-white/25 focus:outline-none"
        >
          <option value="">All tiers</option>
          <option value="A">Official (Tier A)</option>
          <option value="B">News (Tier B)</option>
        </select>

        <input
          type="text"
          aria-label="Filter by source"
          placeholder="Source name"
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-white/[0.08] bg-[#090b0f] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-white/25 focus:outline-none"
        />

        <input
          type="date"
          aria-label="From date"
          value={fromDate}
          onChange={(e) => {
            setFromDate(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-white/[0.08] bg-[#090b0f] px-3 py-2 text-xs text-slate-100 focus:border-white/25 focus:outline-none"
        />

        <input
          type="date"
          aria-label="To date"
          value={toDate}
          onChange={(e) => {
            setToDate(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-white/[0.08] bg-[#090b0f] px-3 py-2 text-xs text-slate-100 focus:border-white/25 focus:outline-none"
        />
      </div>

      {feedQuery.isLoading ? (
        <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#101319] p-5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-white/[0.04]" />
          ))}
        </div>
      ) : (
        <NewsList items={data.items} sourceStatuses={data.sourceStatuses} />
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="tabular-nums">
            Page {data.page} of {totalPages} ({data.total} items)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="cursor-pointer rounded-lg border border-white/[0.08] px-3 py-1.5 text-slate-200 transition-colors hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="cursor-pointer rounded-lg border border-white/[0.08] px-3 py-1.5 text-slate-200 transition-colors hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
