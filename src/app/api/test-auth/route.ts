import { NextResponse } from 'next/server';
import { getDb, schema } from '@/server/db/client';
import { isTestAuthEnabled, TEST_AUTH_COOKIE } from '@/server/auth/session';

/**
 * Test-only login/logout endpoint for Playwright E2E runs with USE_MOCK_PROVIDERS=true.
 * Disabled in all non-test environments.
 */
export async function POST(request: Request) {
  if (!isTestAuthEnabled()) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    userId?: string;
    email?: string;
    name?: string;
  };
  const userId = body.userId ?? 'test-user-1';
  const email = body.email ?? 'test@truetick.local';
  const name = body.name ?? 'Test User';

  const db = getDb();
  await db
    .insert(schema.users)
    .values({
      id: userId,
      name,
      email,
      emailVerified: true,
    })
    .onConflictDoNothing();

  const res = NextResponse.json({ ok: true, user: { id: userId, name, email } });
  res.cookies.set(TEST_AUTH_COOKIE, JSON.stringify({ id: userId, name, email }), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
  });
  return res;
}

export async function DELETE() {
  if (!isTestAuthEnabled()) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.delete(TEST_AUTH_COOKIE);
  return res;
}
