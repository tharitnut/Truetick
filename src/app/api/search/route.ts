import { NextResponse } from 'next/server';
import { getServerSession } from '@/server/auth/session';
import { getProviders } from '@/server/providers/registry';

export async function GET(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get('q') ?? '').trim();
  const market = searchParams.get('market') ?? 'US';

  if (market !== 'US' && market !== 'ALL') {
    return NextResponse.json({ error: 'Unsupported market' }, { status: 400 });
  }

  if (q.length < 1) {
    return NextResponse.json({ results: [] });
  }

  const results = await getProviders('US').search.search(q, 'US');
  return NextResponse.json({ results: results.slice(0, 10) });
}
