import { NextResponse } from 'next/server';
import { getServerSession } from '@/server/auth/session';
import {
  AlertError,
  createAlertForUser,
  listAlertsForUser,
} from '@/server/services/alerts';

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const items = await listAlertsForUser(session.user.id);
  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  try {
    const created = await createAlertForUser(session.user.id, body);
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    if (err instanceof AlertError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
