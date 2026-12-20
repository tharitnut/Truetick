import { z } from 'zod';
import { getEnv } from '@/server/lib/env';
import { withRateLimitAndBackoff } from '@/server/lib/rate-limit';
import { ProviderError, type NewsProvider, type NormalizedNewsItem } from '../types';

const SEC_TICKERS_URL = 'https://www.sec.gov/files/company_tickers.json';
const SEC_SUBMISSIONS_BASE = 'https://data.sec.gov/submissions';

const secCompanyTickersSchema = z.record(
  z.string(),
  z.object({
    cik_str: z.union([z.number().int(), z.string()]),
    ticker: z.string(),
    title: z.string(),
  })
);

const secSubmissionsSchema = z.object({
  cik: z.string(),
  name: z.string().optional(),
  filings: z.object({
    recent: z.object({
      accessionNumber: z.array(z.string()),
      filingDate: z.array(z.string()),
      acceptanceDateTime: z.array(z.string()).optional(),
      form: z.array(z.string()),
      primaryDocDescription: z.array(z.string()).optional(),
    }),
  }),
});

interface CikCacheEntry {
  map: Map<string, string>; // UPPERCASE ticker -> 10-digit zero-padded CIK
  fetchedAtMs: number;
}

let cikCache: CikCacheEntry | null = null;
const CIK_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function padCik10(cik: string | number): string {
  return String(cik).replace(/\D/g, '').padStart(10, '0');
}

function mapSecHttpError(status: number, endpoint: string): ProviderError {
  if (status === 429) {
    return new ProviderError('RATE_LIMITED', 'sec-edgar', `SEC EDGAR rate limited on ${endpoint}`, 429);
  }
  if (status === 401 || status === 403) {
    return new ProviderError('UNAUTHORIZED', 'sec-edgar', `SEC EDGAR unauthorized on ${endpoint}`, status);
  }
  if (status === 404) {
    return new ProviderError('NOT_FOUND', 'sec-edgar', `SEC EDGAR not found on ${endpoint}`, 404);
  }
  return new ProviderError('UPSTREAM_ERROR', 'sec-edgar', `SEC EDGAR HTTP ${status} on ${endpoint}`, status);
}

export function parseSecSubmissionsResponse(
  raw: unknown,
  ticker: string,
  sinceIso?: string
): NormalizedNewsItem[] {
  const parsed = secSubmissionsSchema.safeParse(raw);
  if (!parsed.success) {
    console.error('[provider:sec-edgar] parse failure on /submissions:', parsed.error.issues[0]?.message);
    throw new ProviderError('PARSE_ERROR', 'sec-edgar', 'Invalid SEC EDGAR submissions response');
  }

  const cik10 = padCik10(parsed.data.cik);
  const cikInt = String(Number(cik10));
  const recent = parsed.data.filings.recent;
  const count = Math.min(recent.accessionNumber.length, 25);
  const sinceMs = sinceIso ? new Date(sinceIso).getTime() : null;
  const items: NormalizedNewsItem[] = [];

  for (let i = 0; i < count; i++) {
    const accession = recent.accessionNumber[i];
    const filingDate = recent.filingDate[i];
    const form = recent.form[i]?.trim();
    if (!accession || !filingDate || !form) continue;

    const acceptanceRaw = recent.acceptanceDateTime?.[i];
    const publishedDate =
      acceptanceRaw && !Number.isNaN(Date.parse(acceptanceRaw))
        ? new Date(acceptanceRaw)
        : new Date(`${filingDate}T21:00:00.000Z`);

    if (Number.isNaN(publishedDate.getTime())) continue;
    if (sinceMs !== null && publishedDate.getTime() < sinceMs) continue;

    const desc = recent.primaryDocDescription?.[i]?.trim();
    const title = desc ? `${form} — ${desc}` : `${form} filing`;
    const accessionNoDashes = accession.replace(/-/g, '');
    const url = `https://www.sec.gov/Archives/edgar/data/${cikInt}/${accessionNoDashes}/${accession}-index.htm`;

    items.push({
      sourceName: 'SEC EDGAR',
      tier: 'A',
      title,
      url,
      publishedAt: publishedDate.toISOString(),
      snippet: parsed.data.name ? `Issuer: ${parsed.data.name} (${ticker.toUpperCase()})` : null,
      language: 'en',
      matchBasis: `sec_edgar_issuer_cik:${cik10}`,
    });
  }

  return items;
}

async function resolveCik(ticker: string, userAgent: string): Promise<string> {
  const upper = ticker.trim().toUpperCase();
  if (cikCache && Date.now() - cikCache.fetchedAtMs < CIK_CACHE_TTL_MS) {
    const hit = cikCache.map.get(upper) ?? cikCache.map.get(upper.replace('.', '-'));
    if (hit) return hit;
    throw new ProviderError('NOT_FOUND', 'sec-edgar', `No SEC CIK mapping for ${upper}`, 404);
  }

  const map = await withRateLimitAndBackoff('sec', async () => {
    let res: Response;
    try {
      res = await fetch(SEC_TICKERS_URL, {
        headers: { 'User-Agent': userAgent, Accept: 'application/json' },
        cache: 'no-store',
      });
    } catch {
      throw new ProviderError('UPSTREAM_ERROR', 'sec-edgar', 'Network error fetching SEC ticker map');
    }
    if (!res.ok) {
      throw mapSecHttpError(res.status, 'company_tickers.json');
    }
    const json: unknown = await res.json().catch(() => {
      throw new ProviderError('PARSE_ERROR', 'sec-edgar', 'Invalid JSON in SEC ticker map');
    });
    const parsed = secCompanyTickersSchema.safeParse(json);
    if (!parsed.success) {
      throw new ProviderError('PARSE_ERROR', 'sec-edgar', 'Invalid schema in SEC ticker map');
    }
    const nextMap = new Map<string, string>();
    for (const entry of Object.values(parsed.data)) {
      nextMap.set(entry.ticker.toUpperCase(), padCik10(entry.cik_str));
    }
    return nextMap;
  });

  cikCache = { map, fetchedAtMs: Date.now() };
  const hit = map.get(upper) ?? map.get(upper.replace('.', '-'));
  if (!hit) {
    throw new ProviderError('NOT_FOUND', 'sec-edgar', `No SEC CIK mapping for ${upper}`, 404);
  }
  return hit;
}

export class SecEdgarNewsProvider implements NewsProvider {
  readonly name = 'sec-edgar';

  async getNews(
    symbol: string,
    options?: { since?: string }
  ): Promise<NormalizedNewsItem[]> {
    const ticker = symbol.trim().toUpperCase();
    const userAgent = getEnv().SEC_USER_AGENT?.trim();
    if (!userAgent) {
      throw new ProviderError(
        'UNAUTHORIZED',
        'sec-edgar',
        'Missing SEC_USER_AGENT environment variable',
        401
      );
    }

    const cik10 = await resolveCik(ticker, userAgent);
    const endpoint = `/submissions/CIK${cik10}.json`;

    return withRateLimitAndBackoff('sec', async () => {
      let res: Response;
      try {
        res = await fetch(`${SEC_SUBMISSIONS_BASE}/CIK${cik10}.json`, {
          headers: { 'User-Agent': userAgent, Accept: 'application/json' },
          cache: 'no-store',
        });
      } catch {
        throw new ProviderError('UPSTREAM_ERROR', 'sec-edgar', 'Network error calling SEC EDGAR');
      }

      if (!res.ok) {
        throw mapSecHttpError(res.status, endpoint);
      }

      const json: unknown = await res.json().catch(() => {
        throw new ProviderError('PARSE_ERROR', 'sec-edgar', 'Non-JSON response from SEC EDGAR');
      });

      return parseSecSubmissionsResponse(json, ticker, options?.since);
    });
  }
}
