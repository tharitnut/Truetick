import { NextResponse } from 'next/server';
import { getServerSession } from '@/server/auth/session';
import { deleteAlertForUser } from '@/server/services/alerts';

function parseAlertId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id >= 1 && id <= 2_147_483_647 ? id : null;
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ alertId: string }> }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { alertId: rawId } = await context.params;
  const alertId = parseAlertId(rawId);
  if (alertId === null) {
    return NextResponse.json({ error: 'Invalid alertId' }, { status: 400 });
  }

  const deleted = await deleteAlertForUser(session.user.id, alertId);
  if (!deleted) {
    return NextResponse.json({ error: 'Alert not found' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
