import { createHash } from 'node:crypto';
import { and, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { getDb, schema } from '@/server/db/client';
import { isMockProvidersEnabled } from '@/server/lib/env';
import { dedupeInFlight } from '@/server/lib/rate-limit';
import type { Market } from '@/server/lib/time';
import { canonicalizeNewsUrl } from '@/server/lib/url';
import { getProviders } from '@/server/providers/registry';
import { ProviderError, type NormalizedNewsItem } from '@/server/providers/types';

const MAX_SNIPPET_LENGTH = 400;
const FUTURE_TOLERANCE_MS = 5 * 60_000;
const NEWS_CACHE_TTL_MS = 15 * 60_000;

export interface PreparedNewsItem {
  sourceName: string;
  tier: 'A' | 'B';
  title: string;
  urlCanonical: string;
  urlOriginal: string;
  publishedAt: Date;
  snippet: string | null;
  language: string;
  rawHash: string;
  matchBasis: string;
}

export interface NewsItemView {
  id: number;
  sourceName: string;
  tier: 'A' | 'B';
  title: string;
  urlOriginal: string;
  publishedAt: string;
  fetchedAt: string;
  snippet: string | null;
  language: string;
  symbols: { ticker: string; market: 'US'; matchBasis: string }[];
}

export interface SourceStatusView {
  sourceKey: string;
  sourceName: string;
  lastCheckedAt: string;
  lastSuccessAt: string | null;
  lastError: string | null;
}

export function stripHtmlToText(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const text = raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return null;
  if (text.length <= MAX_SNIPPET_LENGTH) return text;
  return `${text.slice(0, MAX_SNIPPET_LENGTH - 3)}...`;
}

export function prepareNewsItemForIngestion(
  item: NormalizedNewsItem,
  now: Date = new Date()
): PreparedNewsItem | null {
  const title = item.title;
  const urlOriginal = item.url.trim();
  const matchBasis = item.matchBasis.trim();

  if (!title.trim() || !urlOriginal || !matchBasis) {
    return null;
  }

  let urlCanonical: string;
  try {
    urlCanonical = canonicalizeNewsUrl(urlOriginal);
  } catch {
    return null;
  }

  const publishedAt = new Date(item.publishedAt);
  if (Number.isNaN(publishedAt.getTime())) {
    return null;
  }

  // Reject items claiming to be published > 5 minutes in the future
  if (publishedAt.getTime() > now.getTime() + FUTURE_TOLERANCE_MS) {
    return null;
  }

  const snippet = stripHtmlToText(item.snippet);
  const rawHash = createHash('sha256')
    .update(
      `${item.sourceName}|${item.tier}|${title}|${urlCanonical}|${publishedAt.toISOString()}|${snippet ?? ''}`
    )
    .digest('hex');

  return {
    sourceName: item.sourceName,
    tier: item.tier,
    title,
    urlCanonical,
    urlOriginal,
    publishedAt,
    snippet,
    language: item.language || 'en',
    rawHash,
    matchBasis,
  };
}

async function recordSourceStatus(
  sourceKey: string,
  sourceName: string,
  error: string | null
): Promise<void> {
  const db = getDb();
  const now = new Date();
  await db
    .insert(schema.providerStatus)
    .values({
      sourceKey,
      sourceName,
      lastCheckedAt: now,
      lastSuccessAt: error === null ? now : null,
      lastError: error,
    })
    .onConflictDoUpdate({
      target: schema.providerStatus.sourceKey,
      set: {
        sourceName,
        lastCheckedAt: now,
        ...(error === null ? { lastSuccessAt: now, lastError: null } : { lastError: error }),
      },
    });
}

async function upsertPreparedNews(symbolId: number, prepared: PreparedNewsItem[]): Promise<void> {
  if (prepared.length === 0) return;
  const db = getDb();
  const now = new Date();

  // Deduplicate within the same batch by urlCanonical
  const byUrl = new Map<string, PreparedNewsItem>();
  for (const item of prepared) {
    if (!byUrl.has(item.urlCanonical)) {
      byUrl.set(item.urlCanonical, item);
    }
  }
  const uniqueItems = [...byUrl.values()];

  const upserted = await db
    .insert(schema.newsItems)
    .values(
      uniqueItems.map((item) => ({
        sourceName: item.sourceName,
        sourceTier: item.tier,
        title: item.title,
        urlCanonical: item.urlCanonical,
        urlOriginal: item.urlOriginal,
        publishedAt: item.publishedAt,
        fetchedAt: now,
        snippet: item.snippet,
        language: item.language,
        rawHash: item.rawHash,
      }))
    )
    .onConflictDoUpdate({
      target: schema.newsItems.urlCanonical,
      set: {
        fetchedAt: now,
        snippet: sql`excluded.snippet`,
        rawHash: sql`excluded.raw_hash`,
      },
    })
    .returning({ id: schema.newsItems.id, urlCanonical: schema.newsItems.urlCanonical });

  const idByUrl = new Map(upserted.map((r) => [r.urlCanonical, r.id]));
  const linkRows = uniqueItems
    .map((item) => {
      const newsId = idByUrl.get(item.urlCanonical);
      return newsId ? { newsId, symbolId, matchBasis: item.matchBasis } : null;
    })
    .filter((r): r is { newsId: number; symbolId: number; matchBasis: string } => r !== null);

  if (linkRows.length > 0) {
    await db.insert(schema.newsSymbols).values(linkRows).onConflictDoNothing();
  }
}

export async function refreshNewsForSymbol(symbol: {
  id: number;
  market: Market;
  ticker: string;
}): Promise<void> {
  await dedupeInFlight(`news:${symbol.market}:${symbol.ticker}`, async () => {
    const providers = getProviders(symbol.market).newsSources;
    const settled = await Promise.allSettled(
      providers.map((p) => p.getNews(symbol.ticker, { market: symbol.market }))
    );

    const allPrepared: PreparedNewsItem[] = [];
    for (let i = 0; i < providers.length; i++) {
      const provider = providers[i];
      const result = settled[i];
      const sourceKey = `${symbol.market}:${symbol.ticker}:${provider.name}`;
      const displayName =
        provider.name === 'sec-edgar'
          ? 'SEC EDGAR'
          : provider.name === 'finnhub'
            ? 'Finnhub'
            : provider.name;

      if (result.status === 'fulfilled') {
        await recordSourceStatus(sourceKey, displayName, null);
        for (const rawItem of result.value) {
          const prepared = prepareNewsItemForIngestion(rawItem);
          if (prepared) {
            allPrepared.push(prepared);
          }
        }
      } else {
        const errMsg =
          result.reason instanceof ProviderError
            ? result.reason.message
            : 'Source unreachable';
        await recordSourceStatus(sourceKey, displayName, errMsg);
      }
    }

    await upsertPreparedNews(symbol.id, allPrepared);
  });
}

export async function getSourceStatuses(
  market: Market = 'US',
  ticker?: string
): Promise<SourceStatusView[]> {
  const db = getDb();
  const useMock = isMockProvidersEnabled();
  const rows = await db.select().from(schema.providerStatus);
  const prefix = ticker ? `${market}:${ticker.toUpperCase()}:` : `${market}:`;

  const filtered = rows.filter((r) => {
    if (!r.sourceKey.startsWith(prefix)) return false;
    return useMock ? r.sourceKey.includes('mock') : !r.sourceKey.includes('mock');
  });

  if (ticker) {
    return filtered.map((r) => ({
      sourceKey: r.sourceKey,
      sourceName: r.sourceName,
      lastCheckedAt: r.lastCheckedAt.toISOString(),
      lastSuccessAt: r.lastSuccessAt ? r.lastSuccessAt.toISOString() : null,
      lastError: r.lastError,
    }));
  }

  // Aggregate latest status per sourceName when listing across all symbols
  const bySource = new Map<string, SourceStatusView>();
  for (const r of filtered) {
    const view: SourceStatusView = {
      sourceKey: r.sourceKey,
      sourceName: r.sourceName,
      lastCheckedAt: r.lastCheckedAt.toISOString(),
      lastSuccessAt: r.lastSuccessAt ? r.lastSuccessAt.toISOString() : null,
      lastError: r.lastError,
    };
    const prev = bySource.get(r.sourceName);
    if (!prev || view.lastCheckedAt > prev.lastCheckedAt) {
      bySource.set(r.sourceName, view);
    }
  }
  return [...bySource.values()];
}

export async function getNewsForSymbol(
  symbol: { id: number; market: Market; ticker: string },
  options: { forceRefresh?: boolean } = {}
): Promise<{ items: NewsItemView[]; sourceStatuses: SourceStatusView[] }> {
  const db = getDb();
  const useMock = isMockProvidersEnabled();

  const existingStatuses = await getSourceStatuses(symbol.market, symbol.ticker);
  const needsRefresh =
    options.forceRefresh ||
    existingStatuses.length === 0 ||
    existingStatuses.some(
      (s) => Date.now() - new Date(s.lastCheckedAt).getTime() > NEWS_CACHE_TTL_MS
    );

  if (needsRefresh) {
    await refreshNewsForSymbol(symbol);
  }

  const rows = await db
    .select({
      id: schema.newsItems.id,
      sourceName: schema.newsItems.sourceName,
      tier: schema.newsItems.sourceTier,
      title: schema.newsItems.title,
      urlOriginal: schema.newsItems.urlOriginal,
      publishedAt: schema.newsItems.publishedAt,
      fetchedAt: schema.newsItems.fetchedAt,
      snippet: schema.newsItems.snippet,
      language: schema.newsItems.language,
      matchBasis: schema.newsSymbols.matchBasis,
    })
    .from(schema.newsSymbols)
    .innerJoin(schema.newsItems, eq(schema.newsSymbols.newsId, schema.newsItems.id))
    .where(eq(schema.newsSymbols.symbolId, symbol.id))
    .orderBy(desc(schema.newsItems.publishedAt))
    .limit(50);

  const filtered = rows.filter((r) =>
    useMock ? r.sourceName === 'Sample Source' : r.sourceName !== 'Sample Source'
  );

  const items: NewsItemView[] = filtered.map((r) => ({
    id: r.id,
    sourceName: r.sourceName,
    tier: r.tier,
    title: r.title,
    urlOriginal: r.urlOriginal,
    publishedAt: r.publishedAt.toISOString(),
    fetchedAt: r.fetchedAt.toISOString(),
    snippet: r.snippet,
    language: r.language,
    symbols: [{ ticker: symbol.ticker, market: symbol.market, matchBasis: r.matchBasis }],
  }));

  return {
    items,
    sourceStatuses: await getSourceStatuses(symbol.market, symbol.ticker),
  };
}

export interface WatchlistNewsFilters {
  ticker?: string;
  tier?: 'A' | 'B';
  source?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
}

export async function getWatchlistNewsFeed(
  userId: string,
  filters: WatchlistNewsFilters = {}
): Promise<{
  items: NewsItemView[];
  total: number;
  page: number;
  pageSize: number;
  sourceStatuses: SourceStatusView[];
}> {
  const db = getDb();
  const useMock = isMockProvidersEnabled();
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, filters.pageSize ?? 20));

  const watched = await db
    .select({
      id: schema.symbols.id,
      market: schema.symbols.market,
      ticker: schema.symbols.ticker,
    })
    .from(schema.watchlistItems)
    .innerJoin(schema.symbols, eq(schema.watchlistItems.symbolId, schema.symbols.id))
    .where(eq(schema.watchlistItems.userId, userId));

  if (watched.length === 0) {
    return {
      items: [],
      total: 0,
      page,
      pageSize,
      sourceStatuses: await getSourceStatuses('US'),
    };
  }

  const targetSymbols = filters.ticker
    ? watched.filter((s) => s.ticker === filters.ticker?.trim().toUpperCase())
    : watched;

  if (targetSymbols.length === 0) {
    return {
      items: [],
      total: 0,
      page,
      pageSize,
      sourceStatuses: await getSourceStatuses('US'),
    };
  }

  const symbolIds = targetSymbols.map((s) => s.id);
  const conditions = [inArray(schema.newsSymbols.symbolId, symbolIds)];

  if (filters.tier) {
    conditions.push(eq(schema.newsItems.sourceTier, filters.tier));
  }
  if (filters.source) {
    conditions.push(eq(schema.newsItems.sourceName, filters.source));
  }
  if (filters.fromDate) {
    conditions.push(gte(schema.newsItems.publishedAt, new Date(`${filters.fromDate}T00:00:00Z`)));
  }
  if (filters.toDate) {
    conditions.push(lte(schema.newsItems.publishedAt, new Date(`${filters.toDate}T23:59:59Z`)));
  }

  const rows = await db
    .select({
      id: schema.newsItems.id,
      sourceName: schema.newsItems.sourceName,
      tier: schema.newsItems.sourceTier,
      title: schema.newsItems.title,
      urlOriginal: schema.newsItems.urlOriginal,
      publishedAt: schema.newsItems.publishedAt,
      fetchedAt: schema.newsItems.fetchedAt,
      snippet: schema.newsItems.snippet,
      language: schema.newsItems.language,
      ticker: schema.symbols.ticker,
      market: schema.symbols.market,
      matchBasis: schema.newsSymbols.matchBasis,
    })
    .from(schema.newsSymbols)
    .innerJoin(schema.newsItems, eq(schema.newsSymbols.newsId, schema.newsItems.id))
    .innerJoin(schema.symbols, eq(schema.newsSymbols.symbolId, schema.symbols.id))
    .where(and(...conditions))
    .orderBy(desc(schema.newsItems.publishedAt))
    .limit(500);

  // Group duplicate news items across multiple watched symbols
  const grouped = new Map<number, NewsItemView>();
  for (const r of rows) {
    const matchesMode = useMock
      ? r.sourceName === 'Sample Source'
      : r.sourceName !== 'Sample Source';
    if (!matchesMode) continue;

    const existing = grouped.get(r.id);
    if (existing) {
      if (!existing.symbols.some((s) => s.ticker === r.ticker)) {
        existing.symbols.push({ ticker: r.ticker, market: r.market, matchBasis: r.matchBasis });
      }
    } else {
      grouped.set(r.id, {
        id: r.id,
        sourceName: r.sourceName,
        tier: r.tier,
        title: r.title,
        urlOriginal: r.urlOriginal,
        publishedAt: r.publishedAt.toISOString(),
        fetchedAt: r.fetchedAt.toISOString(),
        snippet: r.snippet,
        language: r.language,
        symbols: [{ ticker: r.ticker, market: r.market, matchBasis: r.matchBasis }],
      });
    }
  }

  const allItems = [...grouped.values()];
  const total = allItems.length;
  const offset = (page - 1) * pageSize;

  return {
    items: allItems.slice(offset, offset + pageSize),
    total,
    page,
    pageSize,
    sourceStatuses: await getSourceStatuses('US'),
  };
}
