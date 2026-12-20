import { and, eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { isLlmEnabled } from '@/server/analysis/llm';
import { getServerSession } from '@/server/auth/session';
import { getDb, schema } from '@/server/db/client';
import { generateLlmCommentaryForSymbol } from '@/server/services/analysis';

export async function POST(
  _request: Request,
  context: { params: Promise<{ market: string; ticker: string }> }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!isLlmEnabled()) {
    return NextResponse.json({ error: 'AI commentary is not enabled' }, { status: 404 });
  }

  const { market: rawMarket, ticker: rawTicker } = await context.params;
  const market = rawMarket.toUpperCase();
  const ticker = decodeURIComponent(rawTicker).trim().toUpperCase();
  if (market !== 'US' || !ticker) {
    return NextResponse.json({ error: 'Symbol not found' }, { status: 404 });
  }

  const db = getDb();
  const [symbolRow] = await db
    .select()
    .from(schema.symbols)
    .where(and(eq(schema.symbols.market, 'US'), eq(schema.symbols.ticker, ticker)))
    .limit(1);

  if (!symbolRow) {
    return NextResponse.json({ error: 'Symbol not found' }, { status: 404 });
  }

  try {
    const commentary = await generateLlmCommentaryForSymbol(session.user.id, symbolRow);
    return NextResponse.json(commentary);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not generate commentary';
    const status = message.includes('limit') ? 429 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
