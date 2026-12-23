import { and, count, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from '@/server/db/client';
import { compareMoney } from '@/server/lib/money';

export const MAX_ACTIVE_ALERTS = 20;

export const createAlertSchema = z.object({
  symbolId: z.number().int().positive().max(2_147_483_647),
  condition: z.enum(['above', 'below']),
  threshold: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,6})?$/, 'Threshold must be a positive decimal')
    .refine((v) => compareMoney(v, '0') > 0, 'Threshold must be greater than 0'),
});

export class AlertError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'AlertError';
    this.status = status;
  }
}

export interface AlertView {
  id: number;
  symbolId: number;
  ticker: string;
  name: string;
  currency: 'USD';
  condition: 'above' | 'below';
  threshold: string;
  active: boolean;
  triggeredAt: string | null;
}

export async function listAlertsForUser(userId: string): Promise<AlertView[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: schema.alerts.id,
      symbolId: schema.alerts.symbolId,
      ticker: schema.symbols.ticker,
      name: schema.symbols.name,
      currency: schema.symbols.currency,
      condition: schema.alerts.condition,
      threshold: schema.alerts.threshold,
      active: schema.alerts.active,
      triggeredAt: schema.alerts.triggeredAt,
    })
    .from(schema.alerts)
    .innerJoin(schema.symbols, eq(schema.alerts.symbolId, schema.symbols.id))
    .where(eq(schema.alerts.userId, userId))
    .orderBy(desc(schema.alerts.id));

  return rows.map((r) => ({
    ...r,
    triggeredAt: r.triggeredAt ? r.triggeredAt.toISOString() : null,
  }));
}

export async function createAlertForUser(
  userId: string,
  rawInput: unknown
): Promise<{ id: number }> {
  const parsed = createAlertSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AlertError(parsed.error.issues[0]?.message ?? 'Invalid alert input', 400);
  }

  const db = getDb();
  const [symbol] = await db
    .select({ id: schema.symbols.id })
    .from(schema.symbols)
    .where(eq(schema.symbols.id, parsed.data.symbolId))
    .limit(1);

  if (!symbol) {
    throw new AlertError('Symbol not found', 404);
  }

  // shortcut: neon-http is stateless without interactive transactions; double-click races are mitigated by client disabled state
  const [activeCount] = await db
    .select({ value: count() })
    .from(schema.alerts)
    .where(and(eq(schema.alerts.userId, userId), eq(schema.alerts.active, true)));

  if ((activeCount?.value ?? 0) >= MAX_ACTIVE_ALERTS) {
    throw new AlertError(
      `Active alert limit reached (maximum ${MAX_ACTIVE_ALERTS} active alerts).`,
      422
    );
  }

  const [created] = await db
    .insert(schema.alerts)
    .values({
      userId,
      symbolId: parsed.data.symbolId,
      condition: parsed.data.condition,
      threshold: parsed.data.threshold,
      active: true,
    })
    .returning({ id: schema.alerts.id });

  return created;
}

export async function deleteAlertForUser(userId: string, alertId: number): Promise<boolean> {
  const db = getDb();
  const deleted = await db
    .delete(schema.alerts)
    .where(and(eq(schema.alerts.id, alertId), eq(schema.alerts.userId, userId)))
    .returning({ id: schema.alerts.id });

  return deleted.length > 0;
}

/**
 * Evaluate all active, untriggered alerts for a symbol against its latest quote price.
 * Each matching alert is marked triggered once (`triggeredAt = now`, `active = false`).
 */
export async function evaluateAlertsForSymbol(
  symbolId: number,
  latestPrice: string
): Promise<number> {
  const db = getDb();
  const pending = await db
    .select()
    .from(schema.alerts)
    .where(
      and(
        eq(schema.alerts.symbolId, symbolId),
        eq(schema.alerts.active, true),
        isNull(schema.alerts.triggeredAt)
      )
    );

  if (pending.length === 0) {
    return 0;
  }

  const now = new Date();
  let triggeredCount = 0;

  for (const alert of pending) {
    const cmp = compareMoney(latestPrice, alert.threshold);
    const matches =
      (alert.condition === 'above' && cmp >= 0) ||
      (alert.condition === 'below' && cmp <= 0);

    if (matches) {
      const updated = await db
        .update(schema.alerts)
        .set({ active: false, triggeredAt: now })
        .where(and(eq(schema.alerts.id, alert.id), isNull(schema.alerts.triggeredAt)))
        .returning({ id: schema.alerts.id });
      if (updated.length > 0) {
        triggeredCount += 1;
      }
    }
  }

  return triggeredCount;
}
