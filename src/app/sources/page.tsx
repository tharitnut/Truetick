import Link from 'next/link';

const SOURCES = [
  {
    name: 'SEC EDGAR',
    role: 'US Tier A (Official filings)',
    delay: 'Official filing time',
    quota: 'Max 10 req/sec (throttled to 5 req/sec)',
    terms: 'Public government data; requires contactable User-Agent; no scraping bots.',
    checked: '2026-12-15',
  },
  {
    name: 'Finnhub',
    role: 'US Quotes (/quote), Symbol Search (/search), Tier B Company News (/company-news)',
    delay: 'Real-time US quotes; up to 1 year company news',
    quota: '60 calls/min (throttled to 55/min)',
    terms: 'Free tier is for personal, testing, and non-commercial use only. Historical candles are not included on the free tier.',
    checked: '2026-12-15',
  },
  {
    name: 'Twelve Data',
    role: 'US Daily Historical Candles (/time_series)',
    delay: 'End of day (split-adjusted)',
    quota: '8 credits/min, 800 requests/day (throttled to 7/min)',
    terms: 'Free Basic tier is for personal, testing, and side projects only; commercial redistribution prohibited.',
    checked: '2026-12-15',
  },
];

export default function DataSourcesPage() {
  return (
    <div className="space-y-8">
      <div>
        <Link href="/" className="text-xs font-medium text-slate-400 hover:text-slate-100">
          ← Back to Home
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-100">
          Data sources and limitations
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Truetick uses only verifiable external sources and states clearly what is and is not
          covered.
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#101319]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-white/[0.08] text-xs font-medium text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Source</th>
              <th className="px-4 py-3 font-medium">Coverage</th>
              <th className="px-4 py-3 font-medium">Delay</th>
              <th className="px-4 py-3 font-medium">Quota</th>
              <th className="px-4 py-3 font-medium">Terms &amp; Notes</th>
              <th className="px-4 py-3 font-medium">Checked</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {SOURCES.map((s) => (
              <tr key={s.name} className="align-top">
                <td className="px-4 py-4 font-medium text-slate-100">{s.name}</td>
                <td className="px-4 py-4 text-xs text-slate-300">{s.role}</td>
                <td className="px-4 py-4 text-xs text-slate-300">{s.delay}</td>
                <td className="px-4 py-4 font-mono text-xs text-slate-300">{s.quota}</td>
                <td className="px-4 py-4 text-xs text-slate-400">{s.terms}</td>
                <td className="px-4 py-4 font-mono text-xs text-slate-400">{s.checked}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="rounded-xl border border-white/[0.08] bg-[#101319] p-6 space-y-3">
        <h2 className="text-base font-medium text-slate-100">Known limitations</h2>
        <ul className="space-y-1.5 text-sm text-slate-300">
          <li>· US equities only. Thai SET market is deferred to a future phase.</li>
          <li>
            · News coverage is limited to SEC EDGAR filings (Tier A) and Finnhub company-news
            associations (Tier B) — not every financial publisher is covered.
          </li>
          <li>
            · Headlines are never rewritten, translated, or summarized by AI in the news list.
          </li>
          <li>
            · Informational only, not investment advice. Past prices do not predict future results.
          </li>
        </ul>
      </section>
    </div>
  );
}
