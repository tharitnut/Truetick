'use client';

import Link from 'next/link';
import type { NewsItemView, SourceStatusView } from '@/server/services/news';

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

function formatTimeOnly(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(iso));
}

function safeHref(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function NewsList({
  items,
  sourceStatuses,
  showSymbolChips = true,
}: {
  items: NewsItemView[];
  sourceStatuses: SourceStatusView[];
  showSymbolChips?: boolean;
}) {
  const checkedNames = sourceStatuses.map((s) => s.sourceName);
  const failedSources = sourceStatuses.filter((s) => s.lastError !== null);
  const latestChecked = sourceStatuses.reduce<string | null>((latest, s) => {
    if (!latest) return s.lastCheckedAt;
    return s.lastCheckedAt > latest ? s.lastCheckedAt : latest;
  }, null);
  const allSourcesFailed =
    sourceStatuses.length > 0 && failedSources.length === sourceStatuses.length;

  return (
    <div className="space-y-4">
      {sourceStatuses.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#101319] px-4 py-2.5 text-xs text-slate-400">
          <span>
            Sources: <strong className="font-medium text-slate-200">{checkedNames.join(', ')}</strong>
            {latestChecked ? ` · Last checked ${formatTimeOnly(latestChecked)}` : ''}
          </span>
          {failedSources.length > 0 && (
            <span className="text-amber-300">
              {failedSources.map((s) => s.sourceName).join(', ')} could not be reached
            </span>
          )}
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#101319] p-8 text-center text-sm text-slate-400">
          {allSourcesFailed
            ? 'News sources could not be reached right now. Please try again later.'
            : 'No news items found'}
        </div>
      ) : (
        <ul className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#101319]">
          {items.map((item) => {
            const href = safeHref(item.urlOriginal);
            return (
              <li
                key={item.id}
                className="space-y-2 p-5 transition-colors hover:bg-white/[0.02]"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`rounded-md border px-2 py-0.5 font-medium ${
                      item.tier === 'A'
                        ? 'border-sky-500/30 bg-sky-500/10 text-sky-300'
                        : 'border-white/[0.08] bg-white/[0.04] text-slate-300'
                    }`}
                  >
                    {item.tier === 'A' ? 'Official (Tier A)' : 'News (Tier B)'}
                  </span>
                  <span className="font-medium text-slate-300">{item.sourceName}</span>
                  <span className="text-slate-600">·</span>
                  <time dateTime={item.publishedAt} className="text-slate-500">
                    {formatLocalDateTime(item.publishedAt)}
                  </time>
                  {showSymbolChips &&
                    item.symbols.map((sym) => (
                      <Link
                        key={`${item.id}-${sym.ticker}`}
                        href={`/stocks/${sym.market}/${encodeURIComponent(sym.ticker)}`}
                        className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[11px] font-medium text-slate-200 transition-colors hover:border-emerald-500/40 hover:text-emerald-300"
                      >
                        {sym.ticker}
                      </Link>
                    ))}
                </div>

                <div>
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group inline-flex items-baseline gap-1.5 text-sm font-medium text-slate-100 transition-colors hover:text-emerald-400 sm:text-base"
                    >
                      <span>{item.title}</span>
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        className="h-3.5 w-3.5 shrink-0 text-slate-500 transition-colors group-hover:text-emerald-400"
                      >
                        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                        <polyline points="15 3 21 3 21 9" />
                        <line x1="10" y1="14" x2="21" y2="3" />
                      </svg>
                    </a>
                  ) : (
                    <span className="text-sm font-medium text-slate-100 sm:text-base">
                      {item.title}
                    </span>
                  )}
                </div>

                {item.snippet && (
                  <p className="text-xs leading-relaxed text-slate-400 sm:text-sm">
                    {item.snippet}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
