import { NextResponse } from 'next/server';
import { getEnv } from '@/server/lib/env';
import { runScheduledRefresh, verifyCronSecret } from '@/server/services/refresh';

export async function POST(request: Request) {
  const expectedSecret = getEnv().CRON_SECRET;
  const authHeader = request.headers.get('authorization');

  if (!verifyCronSecret(authHeader, expectedSecret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const summary = await runScheduledRefresh();
  return NextResponse.json(summary);
}
