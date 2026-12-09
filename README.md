# Truetick

Follow US stocks with prices, charts, news from real sources, and transparent analysis.

> **Status:** planning. No code yet. See [plan.md](plan.md) for the phased plan and [AGENTS.md](AGENTS.md) for project rules.

## What it will do

- Sign in with GitHub and keep a watchlist of US stocks
- Quotes and historical charts, always labelled with source, time, delay and currency
- News per stock from real sources only (SEC EDGAR filings and a news API). Headlines are shown verbatim with a link to the original. AI never writes or summarizes news.
- An analysis page with self-computed indicators (SMA, RSI, 52-week range, volatility, volume), plus optional clearly labelled AI commentary

## Principles

1. News comes only from real sources, with tier badges (A official / B news outlet).
2. Every number shows where it came from and as of when.
3. Analysis shows the data it used and never gives buy/sell advice.

## Planned stack

Next.js (App Router) · TypeScript · PostgreSQL (Neon) + Drizzle · Tailwind · TanStack Query · zod · Vitest · Playwright · Vercel

## Roadmap

| Phase | Focus |
|-------|-------|
| 0 | Data source research and setup |
| 1 | Foundation, database, provider interfaces, mock provider |
| 2 | Login and watchlist |
| 3 | Quotes and charts |
| 4 | News |
| 5 | Analysis |
| 6 | Dashboard, background refresh, price alerts |
| 7 | Tests, accessibility, CI, deploy |
| 8 | Optional extras (e.g. Thai SET market) |

## Disclaimer

Truetick is informational only. It is **not investment advice**. Past prices do not predict future results.
