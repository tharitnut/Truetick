import { and, asc, desc, eq, gte } from 'drizzle-orm';
import {
  computeAllIndicators,
  type CandleInput,
  type IndicatorsSummary,
} from '@/server/analysis/indicators';
import {
  buildLlmPromptInputs,
  generateAnthropicCommentary,
  isLlmEnabled,
  type LlmPromptInputs,
} from '@/server/analysis/llm';
import { evaluateSignalRules, type SignalStatement } from '@/server/analysis/signals';
import { getDb, schema } from '@/server/db/client';
import { isMockProvidersEnabled } from '@/server/lib/env';
import type { Market } from '@/server/lib/time';

export interface LlmCommentaryView {
  commentary: string;
  model: string;
  inputs: LlmPromptInputs;
  createdAt: string;
}

export interface AnalysisView {
  indicators: IndicatorsSummary;
  signals: SignalStatement[];
  source: string;
  llmEnabled: boolean;
  llmCommentary: LlmCommentaryView | null;
}

// Per-user daily rate limit for optional LLM commentary (10/day)
const userDailyUsage = new Map<string, { date: string; count: number }>();

export async function getAnalysisForSymbol(
  symbol: { id: number; market: Market; ticker: string; currency: 'USD' }
): Promise<AnalysisView> {
  const db = getDb();
  const useMock = isMockProvidersEnabled();

  const start = new Date();
  start.setUTCDate(start.getUTCDate() - 400);
  const startStr = start.toISOString().slice(0, 10);

  let rows = await db
    .select()
    .from(schema.candlesDaily)
    .where(and(eq(schema.candlesDaily.symbolId, symbol.id), gte(schema.candlesDaily.date, startStr)))
    .orderBy(asc(schema.candlesDaily.date));

  rows = rows.filter((r) =>
    useMock ? r.source === 'mock-provider' : r.source !== 'mock-provider'
  );

  const candles: CandleInput[] = rows.map((r) => ({
    date: r.date,
    open: r.open,
    high: r.high,
    low: r.low,
    close: r.close,
    volume: r.volume,
  }));

  const indicators = computeAllIndicators(candles);
  const signals = evaluateSignalRules(indicators);
  const source = rows[rows.length - 1]?.source ?? (useMock ? 'mock-provider' : 'twelvedata');

  // Persist indicator run once per day/asOf to avoid duplicate rows on refresh
  if (indicators.seriesLength > 0 && indicators.asOf) {
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);

    const [existingRun] = await db
      .select({ id: schema.analysisRuns.id })
      .from(schema.analysisRuns)
      .where(
        and(
          eq(schema.analysisRuns.symbolId, symbol.id),
          eq(schema.analysisRuns.kind, 'indicators'),
          gte(schema.analysisRuns.createdAt, todayStart)
        )
      )
      .limit(1);

    if (!existingRun) {
      await db.insert(schema.analysisRuns).values({
        symbolId: symbol.id,
        kind: 'indicators',
        inputs: {
          seriesLength: indicators.seriesLength,
          asOf: indicators.asOf,
          source,
        },
        output: {
          indicators: indicators as unknown as Record<string, unknown>,
          signals,
        },
      });
    }
  }

  const llmEnabled = isLlmEnabled();
  let llmCommentary: LlmCommentaryView | null = null;

  if (llmEnabled) {
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);
    const [cachedLlm] = await db
      .select()
      .from(schema.analysisRuns)
      .where(
        and(
          eq(schema.analysisRuns.symbolId, symbol.id),
          eq(schema.analysisRuns.kind, 'llm'),
          gte(schema.analysisRuns.createdAt, todayStart)
        )
      )
      .orderBy(desc(schema.analysisRuns.createdAt))
      .limit(1);

    if (cachedLlm) {
      const out = cachedLlm.output as { commentary?: string };
      if (out.commentary) {
        llmCommentary = {
          commentary: out.commentary,
          model: cachedLlm.model ?? 'claude',
          inputs: cachedLlm.inputs as unknown as LlmPromptInputs,
          createdAt: cachedLlm.createdAt.toISOString(),
        };
      }
    }
  }

  return {
    indicators,
    signals,
    source,
    llmEnabled,
    llmCommentary,
  };
}

export async function generateLlmCommentaryForSymbol(
  userId: string,
  symbol: { id: number; market: Market; ticker: string; currency: 'USD' }
): Promise<LlmCommentaryView> {
  if (!isLlmEnabled()) {
    throw new Error('LLM commentary is not configured');
  }

  const db = getDb();
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayStart = new Date(`${todayStr}T00:00:00.000Z`);

  // Check per-symbol daily cache first
  const [cached] = await db
    .select()
    .from(schema.analysisRuns)
    .where(
      and(
        eq(schema.analysisRuns.symbolId, symbol.id),
        eq(schema.analysisRuns.kind, 'llm'),
        gte(schema.analysisRuns.createdAt, todayStart)
      )
    )
    .orderBy(desc(schema.analysisRuns.createdAt))
    .limit(1);

  if (cached) {
    const out = cached.output as { commentary?: string };
    if (out.commentary) {
      return {
        commentary: out.commentary,
        model: cached.model ?? 'claude',
        inputs: cached.inputs as unknown as LlmPromptInputs,
        createdAt: cached.createdAt.toISOString(),
      };
    }
  }

  // Prune stale-date entries and enforce per-user rate limit (10/day)
  for (const [uid, entry] of userDailyUsage.entries()) {
    if (entry.date !== todayStr) {
      userDailyUsage.delete(uid);
    }
  }
  const usage = userDailyUsage.get(userId);
  if (usage && usage.count >= 10) {
    throw new Error('Daily AI commentary limit reached (10 requests per day)');
  }

  const analysis = await getAnalysisForSymbol(symbol);
  const newsRows = await db
    .select({
      sourceName: schema.newsItems.sourceName,
      publishedAt: schema.newsItems.publishedAt,
      title: schema.newsItems.title,
    })
    .from(schema.newsSymbols)
    .innerJoin(schema.newsItems, eq(schema.newsSymbols.newsId, schema.newsItems.id))
    .where(eq(schema.newsSymbols.symbolId, symbol.id))
    .orderBy(desc(schema.newsItems.publishedAt))
    .limit(10);

  const inputs = buildLlmPromptInputs(
    symbol.ticker,
    symbol.currency,
    analysis.indicators,
    newsRows.map((r) => ({
      sourceName: r.sourceName,
      publishedAt: r.publishedAt.toISOString(),
      title: r.title,
    }))
  );

  const result = await generateAnthropicCommentary(inputs);
  const now = new Date();

  await db.insert(schema.analysisRuns).values({
    symbolId: symbol.id,
    kind: 'llm',
    inputs: inputs as unknown as Record<string, unknown>,
    output: { commentary: result.commentary, filtered: result.filtered },
    model: result.model,
    createdAt: now,
  });

  userDailyUsage.set(userId, {
    date: todayStr,
    count: usage && usage.date === todayStr ? usage.count + 1 : 1,
  });

  return {
    commentary: result.commentary,
    model: result.model,
    inputs,
    createdAt: now.toISOString(),
  };
}
