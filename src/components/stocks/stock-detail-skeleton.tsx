export function StockDetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading stock details" className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="h-3 w-28 animate-pulse rounded bg-slate-800/70" />
          <div className="flex items-center gap-3">
            <div className="h-8 w-24 animate-pulse rounded bg-slate-800/80" />
            <div className="h-5 w-36 animate-pulse rounded bg-slate-800/60" />
          </div>
          <div className="h-4 w-44 animate-pulse rounded bg-slate-800/60" />
        </div>
        <div className="h-9 w-36 animate-pulse rounded-lg bg-slate-800/70" />
      </div>

      {/* Price block */}
      <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="flex items-baseline gap-4">
          <div className="h-9 w-40 animate-pulse rounded bg-slate-800/80" />
          <div className="h-5 w-28 animate-pulse rounded bg-slate-800/60" />
        </div>
        <div className="h-3 w-80 max-w-full animate-pulse rounded bg-slate-800/60" />
      </div>

      {/* Chart block */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="h-6 w-28 animate-pulse rounded bg-slate-800/80" />
          <div className="flex gap-1.5">
            <div className="h-7 w-10 animate-pulse rounded-md bg-slate-800/70" />
            <div className="h-7 w-10 animate-pulse rounded-md bg-slate-800/70" />
            <div className="h-7 w-10 animate-pulse rounded-md bg-slate-800/70" />
            <div className="h-7 w-10 animate-pulse rounded-md bg-slate-800/70" />
          </div>
        </div>
        <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <div className="h-72 w-full animate-pulse rounded-lg bg-slate-800/60" />
          <div className="flex items-center justify-between border-t border-slate-800 pt-3">
            <div className="h-3 w-2/3 animate-pulse rounded bg-slate-800/60" />
            <div className="h-3 w-28 animate-pulse rounded bg-slate-800/60" />
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <div className="h-3 w-24 animate-pulse rounded bg-slate-800/60" />
          <div className="h-5 w-44 animate-pulse rounded bg-slate-800/80" />
        </div>
        <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <div className="h-3 w-28 animate-pulse rounded bg-slate-800/60" />
          <div className="h-5 w-32 animate-pulse rounded bg-slate-800/80" />
        </div>
      </div>

      {/* News */}
      <div className="space-y-3">
        <div className="h-6 w-48 animate-pulse rounded bg-slate-800/80" />
        <div className="h-9 w-full animate-pulse rounded-lg bg-slate-800/60" />
        <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900/50">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2 p-4">
              <div className="h-3 w-56 animate-pulse rounded bg-slate-800/60" />
              <div className="h-5 w-5/6 animate-pulse rounded bg-slate-800/80" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-slate-800/50" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
