# Truetick

> **Informational only, not investment advice.** Past prices do not predict future results.

A US-equities watchlist, verifiable news, and technical analysis web application built with **Next.js (App Router)**, **TypeScript (strict)**, **PostgreSQL (Neon)**, and **Drizzle ORM**.

Every number displays its source, delay, currency (`USD`), and `as_of` timestamp in your local time zone. News titles are shown verbatim from official filings and financial outlets without LLM rewriting or hallucinated summaries.

---

## Screenshots

| Watchlist & Search | Stock Detail (Chart + Provenance) |
| --- | --- |
| _Screenshot placeholder: `/watchlist`_ | _Screenshot placeholder: `/stocks/US/AAPL`_ |

| Verifiable News & Filings | Dashboard & Alerts |
| --- | --- |
| _Screenshot placeholder: `/stocks/US/AAPL` (News tab)_ | _Screenshot placeholder: `/dashboard`_ |

---

## Architecture

```mermaid
flowchart LR
  UI["Next.js App Router UI<br/>(Server + Client Components)"]
  API["Route Handlers<br/>(/api/watchlist, /api/stocks, /api/refresh)"]
  Services["Domain Services<br/>(quotes, history, news, analysis, alerts)"]
  Providers["Provider Adapters + Zod<br/>(Mock / SEC EDGAR / Finnhub / Twelve Data)"]
  Limiter["Token-Bucket Rate Limiter<br/>+ In-Flight Dedupe"]
  DB[("Neon PostgreSQL<br/>(Drizzle ORM)")]
  Cron["GitHub Actions Cron<br/>(POST /api/refresh)"]

  UI --> API
  UI --> Services
  API --> Services
  Cron -->|"Bearer CRON_SECRET"| API
  Services --> DB
  Services --> Limiter
  Limiter --> Providers
```

---

## Core Design Principles

### 1. News Integrity
- **Verbatim display:** Only `title`, `source_name`, `published_at`, `url`, and optional provider `snippet` are stored and rendered. No LLM rewriting, translation, or headline generation.
- **Explicit source tiers:**
  - **Tier A (Official):** SEC EDGAR submissions (`10-K`, `10-Q`, `8-K`, `4`, etc.).
  - **Tier B (News Outlet):** Finnhub company news with publisher attribution.
- **Explicit matching (`match_basis`):** Links between news items and symbols come strictly from the provider's own symbol/CIK association, never free-text guessing.
- **Safe links & deduplication:** URLs are canonicalized (tracking parameters stripped) and rendered with `rel="noopener noreferrer"`.

### 2. Two-Layer Analysis
- **Layer 1 (Deterministic Indicators):** Pure TypeScript calculations tested against reference fixtures (`SMA 20/50/200`, `EMA 12/26`, `RSI 14`, annualized 20-day volatility, 52-week high/low range, and rule-based technical summary).
- **Layer 2 (Optional LLM Commentary):** Only runs when `ANTHROPIC_API_KEY` is configured. Receives strictly structured indicator numbers and stored verbatim headlines, treats headlines as untrusted data, refuses buy/sell/hold recommendations or price targets, and renders inside an **"AI-generated commentary, not investment advice"** box alongside its exact inputs.

### 3. Graceful Degradation & Provenance
- When `USE_MOCK_PROVIDERS=true`, every page displays a visible **`SAMPLE DATA`** banner and synthetic providers are clearly labeled `mock-provider`.
- When an upstream provider fails or is rate-limited, Truetick serves the last stored database snapshot with its age and a clear refresh-error notice rather than hiding data.

---

## Data Sources & Limitations

Verified against provider documentation on **`2026-12-15`** (also available in-app at [`/sources`](/sources)):

| Source | Role | Coverage & Delay | Rate Limit / Quota | Notes |
| --- | --- | --- | --- | --- |
| **SEC EDGAR** | Tier A official filings | US public companies (CIK-mapped); official filing timestamps | Max `< 10 req/s` (app throttles well below) | Requires `SEC_USER_AGENT` (`AppName contact@email`) |
| **Finnhub** | Live/delayed quotes, ticker search, Tier B news | US equities; free tier ~15 min delayed or EOD depending on venue | 60 calls/min free tier | Commercial redistribution requires paid plan |
| **Twelve Data** | Split-adjusted daily OHLCV history | US equities (`1day` `time_series`) | 8 calls/min, 800/day free tier | Used for historical charts and indicator calculations |

**Known limitations:**
- **US equities only** in the current release (Thai SET market is deferred to a future phase).
- Free-tier provider quotas are shared across users; background refreshes use token-bucket throttling and in-flight request deduplication.
- Price alerts are evaluated when quotes are refreshed (either on page load or via the scheduled refresh job), not tick-by-tick streaming.

---

## Local Setup (Mock-First)

You can run the full application locally without any live market API keys using `USE_MOCK_PROVIDERS=true`.

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and set at minimum:
   ```env
   DATABASE_URL="postgresql://..."
   AUTH_SECRET="your-random-32-char-secret"
   AUTH_GITHUB_ID="your-github-oauth-client-id"
   AUTH_GITHUB_SECRET="your-github-oauth-client-secret"
   USE_MOCK_PROVIDERS="true"
   ```
   > For live data, set `USE_MOCK_PROVIDERS="false"` and add `FINNHUB_API_KEY`, `TWELVE_DATA_API_KEY`, and `SEC_USER_AGENT`.

3. **Run database migrations:**
   ```bash
   npm run db:migrate
   ```

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

5. **Run checks & tests:**
   ```bash
   npm run check          # ESLint + TypeScript + Vitest unit tests
   npm run test:coverage  # Server unit test coverage report
   npm run build          # Production Next.js build
   npm run test:e2e       # Playwright E2E + axe-core accessibility tests (mock mode)
   ```

---

## Deployment (Vercel + Neon)

1. **Database (Neon):** Create a Neon PostgreSQL database and run `npm run db:migrate` against the production `DATABASE_URL`.
2. **Hosting (Vercel):**
   - Connect the GitHub repository to Vercel.
   - Set all required environment variables in Vercel Project Settings (`DATABASE_URL`, `AUTH_SECRET`, `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, `CRON_SECRET`, `USE_MOCK_PROVIDERS`, and live provider keys if enabled).
   - Register the production callback URL (`https://<your-domain>/api/auth/callback/github`) in your GitHub OAuth App.
3. **Scheduled Refresh (`.github/workflows/refresh.yml`):**
   - Add `TRUETICK_BASE_URL` (e.g. `https://truetick.vercel.app`) and `CRON_SECRET` to your GitHub repository Secrets.
   - The workflow triggers `POST /api/refresh` with `Authorization: Bearer <CRON_SECRET>` on schedule to keep followed watchlist symbols updated and evaluate price alerts.

---

## Disclaimer

Truetick is a personal portfolio project built for informational and educational purposes only. Nothing in this application constitutes financial, investment, tax, or legal advice.
