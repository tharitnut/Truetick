# Data Sources & Terms (Phase 0)

> Last checked: 2026-12-15
> Scope: US equities only (Thai SET deferred to Phase 8).

## Summary of Candidate Providers

| Source | Role | Free Quota / Rate Limit | Cost | Data Delay | Public Display / Commercial Terms | Official Links |
|--------|------|-------------------------|------|------------|-----------------------------------|----------------|
| **SEC EDGAR** | US Tier A (Official filings) | Max **10 req/sec** per IP (no API key; requires `User-Agent: <AppName> <Email>`) | Free | Official filing time | Public government data; automated scraping outside APIs is prohibited; must send valid contactable `User-Agent`. | [EDGAR APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) · [Developer Resources](https://www.sec.gov/developer) |
| **Twelve Data** | US Quotes & Historical Daily Candles (`time_series`) | **8 credits/min**, **800 requests/day**, up to 5,000 data points/req | Free (Basic plan) | Real-time / delayed (partial US venue coverage on free feed) | Personal, testing, and side projects only; commercial use and public redistribution prohibited on free tier. | [Twelve Data](https://twelvedata.com/) |
| **Finnhub** | US Quotes (`/quote`) & Tier B Company News (`/company-news`) | **60 calls/min**, max 30 calls/sec burst | Free tier ($0) | Real-time US quotes; up to 1 year historical company news | Personal, testing, and non-commercial academic use only; commercial/public customer-facing use requires paid plan. Note: `/stock/candle` (historical OHLC) is **paid/restricted** on free tier. | [Finnhub](https://finnhub.io/) |
| **Yahoo Finance (unofficial)** | Not used | N/A | N/A | N/A | Unofficial libraries risk IP blocking and ToS violations; **excluded**. | — |

## Selected Architecture (Verified 2026-12-15)

- **US Tier A News (Official Filings):** **SEC EDGAR**
  - Ticker-to-CIK map: `https://www.sec.gov/files/company_tickers.json`
  - Submissions per company: `https://data.sec.gov/submissions/CIK{10-digit-padded}.json`
  - Env var: `SEC_USER_AGENT` (`Truetick <contact-email>`)
- **US Quotes & Daily History:** **Twelve Data** (or **Twelve Data** for daily history + **Finnhub** for quotes/news)
  - *Why:* Finnhub's free tier does not include `/stock/candle` (historical daily OHLC), whereas Twelve Data's free tier includes `time_series` (800 req/day, 8 req/min).
- **US Tier B News (News Outlets):** **Finnhub** (`/api/v1/company-news`)
  - *Why:* Includes per-ticker company news association on the free tier (60 req/min).

## Verification Checklist (Phase 0)

- [x] `SEC_USER_AGENT` set with a real contact email and tested (`company_tickers.json` + `submissions/CIK0000320193.json` returned HTTP 200)
- [x] US price/history provider key obtained (`US_QUOTE_API_KEY` — Twelve Data) and verified (`/quote` and `/time_series` returned `ok` for `AAPL`)
- [x] US news provider key obtained (`US_NEWS_API_KEY` — Finnhub) and verified (`/company-news` returned 249 items for `AAPL`)
- [x] Terms & public-display limitations acknowledged (portfolio/personal demo; use `USE_MOCK_PROVIDERS=true` for public demo if needed)
