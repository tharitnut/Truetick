'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { formatFixed } from '@/lib/format';
import { en } from '@/lib/i18n/en';
import type { SymbolSearchResult } from '@/server/providers/types';
import type { WatchlistEntry } from '@/server/services/watchlist';

function formatLocalAsOf(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(d);
}

function formatDelayLabel(delayMinutes: number | null, session: string): string {
  if (session === 'closed') return 'closed';
  if (delayMinutes === null) return en.market.delays.eod;
  if (delayMinutes === 0) return en.market.delays.realtime;
  return `delayed ${delayMinutes} min`;
}

function renderChangeBadge(change: string, changePct: string) {
  const formattedChange = formatFixed(change, 2);
  const formattedPct = formatFixed(changePct, 2);
  const isNegative = formattedChange.startsWith('-');
  const isZero = formattedChange === '0.00';
  const arrow = isZero ? '•' : isNegative ? '▼' : '▲';
  const sign = isNegative || isZero ? '' : '+';
  const badgeClass = isZero
    ? 'border-white/[0.08] bg-white/[0.03] text-slate-300'
    : isNegative
      ? 'border-rose-500/25 bg-rose-500/10 text-rose-300'
      : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs font-medium tabular-nums ${badgeClass}`}
    >
      {arrow} {sign}
      {formattedChange} ({sign}
      {formattedPct}%)
    </span>
  );
}

export function WatchlistClient({ initialItems }: { initialItems: WatchlistEntry[] }) {
  const queryClient = useQueryClient();
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [editingNotes, setEditingNotes] = useState<Record<number, string>>({});

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const watchlistQuery = useQuery({
    queryKey: ['watchlist'],
    queryFn: async (): Promise<WatchlistEntry[]> => {
      const res = await fetch('/api/watchlist');
      if (!res.ok) {
        throw new Error(en.watchlist.errorLoad);
      }
      const data = (await res.json()) as { items: WatchlistEntry[] };
      return data.items;
    },
    initialData: initialItems,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });

  const searchQuery = useQuery({
    queryKey: ['symbol-search', debouncedQuery],
    queryFn: async (): Promise<SymbolSearchResult[]> => {
      const res = await fetch(`/api/search?q=${encodeURIComponent(debouncedQuery)}&market=US`);
      if (!res.ok) {
        throw new Error('Search failed');
      }
      const data = (await res.json()) as { results: SymbolSearchResult[] };
      return data.results;
    },
    enabled: debouncedQuery.length >= 1,
  });

  const followMutation = useMutation({
    mutationFn: async (symbol: SymbolSearchResult) => {
      const res = await fetch('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ market: symbol.market, ticker: symbol.ticker }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? 'Could not follow symbol');
      }
      return data;
    },
    onMutate: async (symbol) => {
      setActionError(null);
      await queryClient.cancelQueries({ queryKey: ['watchlist'] });
      const previous = queryClient.getQueryData<WatchlistEntry[]>(['watchlist']) ?? [];
      if (!previous.some((item) => item.ticker === symbol.ticker)) {
        const optimistic: WatchlistEntry = {
          symbolId: -Date.now(),
          market: symbol.market,
          ticker: symbol.ticker,
          name: symbol.name,
          exchange: symbol.exchange,
          currency: symbol.currency,
          note: null,
          addedAt: new Date().toISOString(),
          quote: null,
        };
        queryClient.setQueryData<WatchlistEntry[]>(['watchlist'], [optimistic, ...previous]);
      }
      return { previous };
    },
    onError: (err, _symbol, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['watchlist'], context.previous);
      }
      setActionError(err instanceof Error ? err.message : 'Could not follow symbol');
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['watchlist'] });
    },
  });

  const unfollowMutation = useMutation({
    mutationFn: async (symbolId: number) => {
      const res = await fetch(`/api/watchlist/${symbolId}`, { method: 'DELETE' });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? 'Could not unfollow symbol');
      }
      return data;
    },
    onMutate: async (symbolId) => {
      setActionError(null);
      await queryClient.cancelQueries({ queryKey: ['watchlist'] });
      const previous = queryClient.getQueryData<WatchlistEntry[]>(['watchlist']) ?? [];
      queryClient.setQueryData<WatchlistEntry[]>(
        ['watchlist'],
        previous.filter((item) => item.symbolId !== symbolId)
      );
      return { previous };
    },
    onError: (err, _symbolId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['watchlist'], context.previous);
      }
      setActionError(err instanceof Error ? err.message : 'Could not unfollow symbol');
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['watchlist'] });
    },
  });

  const noteMutation = useMutation({
    mutationFn: async ({ symbolId, note }: { symbolId: number; note: string }) => {
      const res = await fetch(`/api/watchlist/${symbolId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? 'Could not save note');
      }
    },
    onSuccess: (_data, variables) => {
      setActionError(null);
      setEditingNotes((prev) => {
        const next = { ...prev };
        delete next[variables.symbolId];
        return next;
      });
      void queryClient.invalidateQueries({ queryKey: ['watchlist'] });
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Could not save note');
    },
  });

  const items = watchlistQuery.data ?? [];
  const followedTickers = new Set(items.map((item) => item.ticker));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
            {en.watchlist.title}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            US equities with cached quotes and source provenance
          </p>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs text-slate-400 tabular-nums">
          <span aria-live="polite" className="text-slate-400">
            {watchlistQuery.isFetching ? 'Updating…' : 'Auto 60s'}
          </span>
          <span className="text-slate-400">·</span>
          <span>{items.length} / 50 symbols</span>
        </div>
      </div>

      <div className="space-y-2">
        <div className="relative">
          <label htmlFor="symbol-search" className="sr-only">
            {en.watchlist.searchLabel}
          </label>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            id="symbol-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by ticker or company"
            className="w-full rounded-xl border border-white/[0.08] bg-[#101319] py-2.5 pl-10 pr-4 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:border-emerald-400/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50"
          />
        </div>

        {debouncedQuery.length >= 1 && (
          <div className="rounded-xl border border-white/[0.08] bg-[#101319] p-1.5">
            {searchQuery.isLoading ? (
              <p className="px-3 py-2 text-xs text-slate-400">{en.watchlist.searching}</p>
            ) : searchQuery.isError ? (
              <p className="px-3 py-2 text-xs text-rose-400">Could not search symbols</p>
            ) : (searchQuery.data?.length ?? 0) === 0 ? (
              <p className="px-3 py-2 text-xs text-slate-400">{en.watchlist.noResults}</p>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {searchQuery.data?.map((result) => {
                  const isFollowed = followedTickers.has(result.ticker);
                  return (
                    <li
                      key={`${result.market}-${result.ticker}`}
                      className="flex items-center justify-between rounded-lg px-3 py-2 transition-colors hover:bg-white/[0.04]"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-medium text-slate-100">
                          {result.ticker}
                        </span>
                        <span className="text-xs text-slate-400">{result.name}</span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {result.market} · {result.exchange}
                        </span>
                      </div>
                      {isFollowed ? (
                        <span className="text-xs font-medium text-emerald-400">
                          {en.watchlist.following}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => followMutation.mutate(result)}
                          disabled={followMutation.isPending}
                          className="cursor-pointer rounded-lg bg-slate-100 px-3 py-1 text-xs font-medium text-slate-950 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {en.watchlist.follow}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-950/30 px-4 py-2.5 text-sm text-rose-200"
        >
          {actionError}
        </div>
      )}

      {watchlistQuery.isLoading ? (
        <p className="text-sm text-slate-400">{en.watchlist.loading}</p>
      ) : watchlistQuery.isError ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-5 space-y-3">
          <p className="text-sm text-rose-200">{en.watchlist.errorLoad}</p>
          <button
            type="button"
            onClick={() => void watchlistQuery.refetch()}
            className="cursor-pointer rounded-lg border border-white/[0.1] bg-[#161a22] px-3.5 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:bg-white/[0.08]"
          >
            {en.watchlist.retry}
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#101319] p-10 text-center space-y-1.5">
          <h2 className="text-sm font-medium text-slate-100">{en.watchlist.emptyTitle}</h2>
          <p className="text-xs text-slate-400">{en.watchlist.emptyDescription}</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#101319]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/[0.08] text-xs font-medium text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">{en.watchlist.columns.symbol}</th>
                <th className="px-4 py-3 font-medium">{en.watchlist.columns.exchange}</th>
                <th className="px-4 py-3 font-medium">{en.watchlist.columns.price}</th>
                <th className="px-4 py-3 font-medium">{en.watchlist.columns.provenance}</th>
                <th className="px-4 py-3 font-medium">{en.watchlist.columns.note}</th>
                <th className="px-4 py-3 text-right font-medium">{en.watchlist.columns.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {items.map((item) => {
                const noteValue = editingNotes[item.symbolId] ?? item.note ?? '';
                const isOptimistic = item.symbolId < 0;

                return (
                  <tr
                    key={`${item.market}-${item.ticker}`}
                    className="align-top transition-colors hover:bg-white/[0.02]"
                  >
                    <td className="px-4 py-4">
                      <Link
                        href={`/stocks/${item.market}/${encodeURIComponent(item.ticker)}`}
                        className="font-mono text-sm font-semibold text-slate-100 transition-colors hover:text-emerald-400"
                      >
                        {item.ticker}
                      </Link>
                      <div className="mt-0.5 text-xs text-slate-400">{item.name}</div>
                    </td>
                    <td className="px-4 py-4">
                      <span className="font-mono text-xs text-slate-300">
                        {item.market} · {item.exchange}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      {item.quote ? (
                        <div className="space-y-1.5">
                          <div className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
                            {formatFixed(item.quote.price, 2)}{' '}
                            <span className="text-xs font-normal text-slate-400">
                              {item.quote.currency}
                            </span>
                          </div>
                          <div>{renderChangeBadge(item.quote.change, item.quote.changePct)}</div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">{en.watchlist.noQuote}</span>
                      )}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-400">
                      {item.quote ? (
                        <div className="space-y-0.5">
                          <div className="text-slate-300">{formatLocalAsOf(item.quote.asOf)}</div>
                          <div className="text-slate-400">
                            {item.quote.source} ·{' '}
                            {formatDelayLabel(item.quote.delayMinutes, item.quote.session)}
                          </div>
                        </div>
                      ) : (
                        <span>—</span>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          maxLength={500}
                          aria-label={`Private note for ${item.ticker}`}
                          value={noteValue}
                          disabled={isOptimistic}
                          onChange={(e) =>
                            setEditingNotes((prev) => ({
                              ...prev,
                              [item.symbolId]: e.target.value,
                            }))
                          }
                          placeholder="Add private note"
                          className="w-44 rounded-lg border border-white/[0.08] bg-[#090b0f] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50 sm:py-1.5"
                        />
                        {!isOptimistic && noteValue !== (item.note ?? '') && (
                          <button
                            type="button"
                            onClick={() =>
                              noteMutation.mutate({ symbolId: item.symbolId, note: noteValue })
                            }
                            className="min-h-[44px] cursor-pointer rounded-lg border border-white/[0.1] bg-[#161a22] px-3 py-2 text-xs font-medium text-slate-100 transition-colors hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-emerald-400 sm:min-h-0 sm:px-2.5 sm:py-1.5"
                          >
                            {en.watchlist.saveNote}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <button
                        type="button"
                        disabled={isOptimistic || unfollowMutation.isPending}
                        onClick={() => unfollowMutation.mutate(item.symbolId)}
                        className="min-h-[44px] cursor-pointer rounded-lg border border-white/[0.08] px-3.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300 focus-visible:outline-2 focus-visible:outline-emerald-400 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0 sm:px-3 sm:py-1.5"
                      >
                        {en.watchlist.unfollow}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
