'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { MiniSparkline } from '@/components/charts/mini-sparkline';
import { NewsList } from '@/components/news/news-list';
import { formatFixed } from '@/lib/format';
import type { DashboardData } from '@/server/services/dashboard';

function formatLocalDateTime(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(iso));
}

export function DashboardClient({ data }: { data: DashboardData }) {
  const router = useRouter();
  const [symbolId, setSymbolId] = useState<string>(
    data.movers[0] ? String(data.movers[0].symbolId) : ''
  );
  const [condition, setCondition] = useState<'above' | 'below'>('above');
  const [threshold, setThreshold] = useState('');
  const [alertError, setAlertError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [isRefreshing, startRefreshTransition] = useTransition();

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible' && !isRefreshing) {
        startRefreshTransition(() => {
          router.refresh();
        });
      }
    }, 60_000);
    return () => clearInterval(timer);
  }, [isRefreshing, router]);

  const triggeredAlerts = data.alerts.filter((a) => a.triggeredAt !== null);
  const activeAlerts = data.alerts.filter((a) => a.active);

  async function handleCreateAlert(e: React.FormEvent) {
    e.preventDefault();
    setAlertError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbolId: Number(symbolId),
          condition,
          threshold: threshold.trim(),
        }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        setAlertError(body.error ?? 'Could not create alert');
        return;
      }
      setThreshold('');
      router.refresh();
    } catch {
      setAlertError('Could not create alert');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteAlert(alertId: number) {
    setAlertError(null);
    try {
      const res = await fetch(`/api/alerts/${alertId}`, { method: 'DELETE' });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setAlertError(body.error ?? 'Could not delete alert');
        return;
      }
      router.refresh();
    } catch {
      setAlertError('Could not delete alert');
    }
  }

  return (
    <div className="space-y-8">
      {/* Header + Market Status */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-100">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-400">
            Top movers, price alerts, and latest news across your watchlist
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#101319] px-3.5 py-2 text-xs text-slate-300">
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${
              data.marketStatus.session === 'open' ? 'bg-emerald-400' : 'bg-slate-500'
            }`}
          />
          <span className="font-medium text-slate-100">
            US {data.marketStatus.session === 'open' ? 'Open' : 'Closed'}
          </span>
          {data.marketStatus.session === 'open' && data.marketStatus.nextCloseIso && (
            <span className="text-slate-400" suppressHydrationWarning>
              · closes {formatLocalDateTime(data.marketStatus.nextCloseIso)}
            </span>
          )}
          {data.marketStatus.session !== 'open' && data.marketStatus.lastCloseIso && (
            <span className="text-slate-400" suppressHydrationWarning>
              · closed {formatLocalDateTime(data.marketStatus.lastCloseIso)}
            </span>
          )}
          {data.marketStatus.session !== 'open' && data.marketStatus.nextOpenIso && (
            <span className="text-slate-400" suppressHydrationWarning>
              · opens {formatLocalDateTime(data.marketStatus.nextOpenIso)}
            </span>
          )}
        </div>
      </div>

      {/* Triggered Alerts Banner */}
      {triggeredAlerts.length > 0 && (
        <section
          aria-label="Triggered price alerts"
          className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-5 space-y-3"
        >
          <h2 className="text-sm font-medium text-amber-200">
            Triggered price alerts ({triggeredAlerts.length})
          </h2>
          <ul className="divide-y divide-amber-500/15">
            {triggeredAlerts.map((alert) => (
              <li
                key={alert.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm text-amber-100"
              >
                <span>
                  <strong className="font-mono">{alert.ticker}</strong> crossed {alert.condition}{' '}
                  <span className="font-mono tabular-nums">
                    {formatFixed(alert.threshold, 2)} {alert.currency}
                  </span>{' '}
                  <span className="text-xs text-amber-300/80">
                    ({formatLocalDateTime(alert.triggeredAt!)})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleDeleteAlert(alert.id)}
                  className="min-h-[44px] cursor-pointer rounded-md border border-amber-500/30 px-3 py-1.5 text-xs text-amber-200 transition-colors hover:bg-amber-500/20 focus-visible:outline-2 focus-visible:outline-amber-400 sm:min-h-0 sm:px-2.5 sm:py-1"
                >
                  Dismiss
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Top Movers + Price Alerts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Top Movers */}
        <section className="space-y-3 lg:col-span-7">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-medium text-slate-100">Watchlist movers</h2>
            <Link
              href="/watchlist"
              className="text-xs font-medium text-slate-400 transition-colors hover:text-slate-100"
            >
              Manage watchlist →
            </Link>
          </div>

          {data.movers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#101319] p-8 text-center text-sm text-slate-400">
              Follow US stocks on your{' '}
              <Link href="/watchlist" className="text-emerald-400 hover:underline">
                watchlist
              </Link>{' '}
              to see top movers here
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#101319]">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/[0.08] text-xs font-medium text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Symbol</th>
                    <th className="px-4 py-3 font-medium">Price</th>
                    <th className="px-4 py-3 font-medium">Change</th>
                    <th className="px-4 py-3 text-right font-medium">Trend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {data.movers.map((item) => {
                    const formattedChange = item.quote ? formatFixed(item.quote.change, 2) : null;
                    const isNeg = formattedChange?.startsWith('-') ?? false;
                    const sign = !formattedChange || isNeg || formattedChange === '0.00' ? '' : '+';
                    const arrow = !item.quote ? '' : isNeg ? '▼ ' : '▲ ';
                    return (
                      <tr
                        key={item.symbolId}
                        className="transition-colors hover:bg-white/[0.02]"
                      >
                        <td className="px-4 py-3">
                          <Link
                            href={`/stocks/${item.market}/${encodeURIComponent(item.ticker)}`}
                            className="font-mono font-semibold text-slate-100 hover:text-emerald-400"
                          >
                            {item.ticker}
                          </Link>
                          <div className="text-xs text-slate-400">{item.name}</div>
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-100">
                          {item.quote ? (
                            <div className="space-y-0.5">
                              <div>
                                {formatFixed(item.quote.price, 2)}{' '}
                                <span className="text-xs text-slate-400">
                                  {item.quote.currency}
                                </span>
                              </div>
                              <div className="font-sans text-xs text-slate-400">
                                {formatLocalDateTime(item.quote.asOf)} · {item.quote.source}
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Unavailable</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums">
                          {item.quote ? (
                            <span className={isNeg ? 'text-rose-300' : 'text-emerald-300'}>
                              {arrow}
                              {sign}
                              {formatFixed(item.quote.changePct, 2)}%
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex justify-end">
                            <MiniSparkline
                              ticker={item.ticker}
                              points={item.sparkline}
                              positive={!isNeg}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Price Alerts */}
        <section className="space-y-3 lg:col-span-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-medium text-slate-100">Price alerts</h2>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {activeAlerts.length} / 20 active
            </span>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#101319] p-5 space-y-4">
            {data.movers.length > 0 ? (
              <form onSubmit={handleCreateAlert} className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <select
                    aria-label="Alert symbol"
                    value={symbolId}
                    onChange={(e) => setSymbolId(e.target.value)}
                    className="rounded-lg border border-white/[0.08] bg-[#090b0f] px-2.5 py-2 text-xs text-slate-100 focus:border-emerald-400/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50"
                  >
                    {data.movers.map((m) => (
                      <option key={m.symbolId} value={String(m.symbolId)}>
                        {m.ticker}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Alert condition"
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as 'above' | 'below')}
                    className="rounded-lg border border-white/[0.08] bg-[#090b0f] px-2.5 py-2 text-xs text-slate-100 focus:border-emerald-400/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50"
                  >
                    <option value="above">Above</option>
                    <option value="below">Below</option>
                  </select>

                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Alert threshold price"
                    placeholder="Price USD"
                    value={threshold}
                    onChange={(e) => setThreshold(e.target.value)}
                    className="rounded-lg border border-white/[0.08] bg-[#090b0f] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50"
                  />
                </div>

                {alertError && (
                  <p role="alert" className="text-xs text-rose-300">
                    {alertError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || !threshold.trim()}
                  className="w-full cursor-pointer rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-950 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? 'Adding alert...' : 'Add price alert'}
                </button>
              </form>
            ) : (
              <p className="text-xs text-slate-400">Follow a stock first to create price alerts</p>
            )}

            {activeAlerts.length > 0 && (
              <ul className="divide-y divide-white/[0.06] border-t border-white/[0.06] pt-2">
                {activeAlerts.map((alert) => (
                  <li
                    key={alert.id}
                    className="flex items-center justify-between py-2 text-xs text-slate-300"
                  >
                    <span>
                      <strong className="font-mono text-slate-100">{alert.ticker}</strong>{' '}
                      {alert.condition}{' '}
                      <span className="font-mono tabular-nums">
                        {formatFixed(alert.threshold, 2)} {alert.currency}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteAlert(alert.id)}
                      className="min-h-[44px] cursor-pointer px-2 text-slate-400 transition-colors hover:text-rose-300 focus-visible:outline-2 focus-visible:outline-emerald-400 sm:min-h-0 sm:px-0"
                    >
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Latest 10 News Items */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-medium text-slate-100">Latest watchlist news</h2>
          <Link
            href="/news"
            className="text-xs font-medium text-slate-400 transition-colors hover:text-slate-100"
          >
            All watchlist news →
          </Link>
        </div>
        <NewsList items={data.news.items} sourceStatuses={data.news.sourceStatuses} />
      </section>
    </div>
  );
}
