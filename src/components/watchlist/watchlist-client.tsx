'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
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
  const isNegative = change.startsWith('-');
  const isZero = change === '0' || change === '0.00';
  const arrow = isZero ? '•' : isNegative ? '▼' : '▲';
  const sign = isNegative || isZero ? '' : '+';
  const colorClass = isZero
    ? 'text-slate-300'
    : isNegative
      ? 'text-rose-400'
      : 'text-emerald-400';

  return (
    <span className={`font-mono text-xs font-medium ${colorClass}`}>
      {arrow} {sign}
      {change} ({sign}
      {changePct}%)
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
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-white">{en.watchlist.title}</h1>

        <div className="relative">
          <label htmlFor="symbol-search" className="sr-only">
            {en.watchlist.searchLabel}
          </label>
          <input
            id="symbol-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={en.watchlist.searchPlaceholder}
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        {debouncedQuery.length >= 1 && (
          <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-3">
            {searchQuery.isLoading ? (
              <p className="text-xs text-slate-400">{en.watchlist.searching}</p>
            ) : searchQuery.isError ? (
              <p className="text-xs text-rose-400">Could not search symbols.</p>
            ) : (searchQuery.data?.length ?? 0) === 0 ? (
              <p className="text-xs text-slate-400">{en.watchlist.noResults}</p>
            ) : (
              <ul className="divide-y divide-slate-800">
                {searchQuery.data?.map((result) => {
                  const isFollowed = followedTickers.has(result.ticker);
                  return (
                    <li
                      key={`${result.market}-${result.ticker}`}
                      className="flex items-center justify-between py-2"
                    >
                      <div>
                        <span className="font-semibold text-white">{result.ticker}</span>
                        <span className="ml-2 text-xs text-slate-400">{result.name}</span>
                        <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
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
                          className="rounded-md bg-emerald-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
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
          className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-2.5 text-sm text-rose-200"
        >
          {actionError}
        </div>
      )}

      {watchlistQuery.isLoading ? (
        <p className="text-sm text-slate-400">{en.watchlist.loading}</p>
      ) : watchlistQuery.isError ? (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/30 p-4 space-y-2">
          <p className="text-sm text-rose-200">{en.watchlist.errorLoad}</p>
          <button
            type="button"
            onClick={() => void watchlistQuery.refetch()}
            className="rounded bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
          >
            {en.watchlist.retry}
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center space-y-2">
          <h2 className="text-base font-semibold text-white">{en.watchlist.emptyTitle}</h2>
          <p className="text-sm text-slate-400">{en.watchlist.emptyDescription}</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/50">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">{en.watchlist.columns.symbol}</th>
                <th className="px-4 py-3">{en.watchlist.columns.exchange}</th>
                <th className="px-4 py-3">{en.watchlist.columns.price}</th>
                <th className="px-4 py-3">{en.watchlist.columns.provenance}</th>
                <th className="px-4 py-3">{en.watchlist.columns.note}</th>
                <th className="px-4 py-3 text-right">{en.watchlist.columns.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {items.map((item) => {
                const noteValue = editingNotes[item.symbolId] ?? item.note ?? '';
                const isOptimistic = item.symbolId < 0;

                return (
                  <tr key={`${item.market}-${item.ticker}`} className="align-top">
                    <td className="px-4 py-3">
                      <Link
                        href={`/stocks/${item.market}/${encodeURIComponent(item.ticker)}`}
                        className="font-semibold text-white hover:text-emerald-400"
                      >
                        {item.ticker}
                      </Link>
                      <div className="text-xs text-slate-400">{item.name}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-200">
                        {item.market} · {item.exchange}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {item.quote ? (
                        <div className="space-y-0.5">
                          <div className="font-mono font-semibold text-white">
                            {item.quote.price} {item.quote.currency}
                          </div>
                          <div>{renderChangeBadge(item.quote.change, item.quote.changePct)}</div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">{en.watchlist.noQuote}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400">
                      {item.quote ? (
                        <div className="space-y-0.5">
                          <div>{formatLocalAsOf(item.quote.asOf)}</div>
                          <div>
                            {item.quote.source} ·{' '}
                            {formatDelayLabel(item.quote.delayMinutes, item.quote.session)}
                          </div>
                        </div>
                      ) : (
                        <span>—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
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
                          placeholder={en.watchlist.notePlaceholder}
                          className="w-44 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white placeholder:text-slate-500"
                        />
                        {!isOptimistic && noteValue !== (item.note ?? '') && (
                          <button
                            type="button"
                            onClick={() =>
                              noteMutation.mutate({ symbolId: item.symbolId, note: noteValue })
                            }
                            className="rounded bg-slate-800 px-2 py-1 text-xs text-slate-200 hover:bg-slate-700"
                          >
                            {en.watchlist.saveNote}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={isOptimistic || unfollowMutation.isPending}
                        onClick={() => unfollowMutation.mutate(item.symbolId)}
                        className="rounded border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-rose-500 hover:text-rose-300 disabled:opacity-50"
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
