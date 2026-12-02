import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";

// Monthly Growth Engine spend per customer. All amounts are integer micro-dollars.
// Reservations are taken before a treg call and settled to the real cost after it, so
// concurrent calls cannot overspend. Every query is scoped to one customerId.

export const MICRO_PER_USD = 1_000_000;
const DEFAULT_MONTHLY_CAP_USD = 10;

export type GrowthBudgetState = {
  period: string;
  spentMicro: number;
  reservedMicro: number;
  capMicro: number;
};

/** UTC calendar month, for example "2026-12". */
export function growthPeriod(now: Date = new Date()): string {
  return now.toISOString().slice(0, 7);
}

/** Default cap per customer per month, from GROWTH_MONTHLY_CAP_USD. */
export function defaultCapMicro(): number {
  const raw = Number(process.env.GROWTH_MONTHLY_CAP_USD);
  const usd = Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_MONTHLY_CAP_USD;
  return Math.round(usd * MICRO_PER_USD);
}

async function readState(customerId: string, period: string): Promise<GrowthBudgetState> {
  const [row] = await db.select()
    .from(schema.growthSpend)
    .where(and(eq(schema.growthSpend.customerId, customerId), eq(schema.growthSpend.period, period)))
    .limit(1);

  return {
    period,
    spentMicro: row?.spentMicro ?? 0,
    reservedMicro: row?.reservedMicro ?? 0,
    capMicro: row?.capMicro ?? defaultCapMicro(),
  };
}

/**
 * Reserves `micro` against the customer's cap for this month. The check and the increment are
 * one conditional UPDATE, so two calls racing at the limit cannot both succeed.
 */
export async function reserveGrowthSpend(
  customerId: string,
  micro: number,
  now?: Date,
): Promise<{ ok: boolean; state: GrowthBudgetState }> {
  const period = growthPeriod(now);
  await db.insert(schema.growthSpend)
    .values({ customerId, period })
    .onConflictDoNothing();

  const table = schema.growthSpend;
  const updated = await db.update(table)
    .set({ reservedMicro: sql`${table.reservedMicro} + ${micro}` })
    .where(and(
      eq(table.customerId, customerId),
      eq(table.period, period),
      sql`${table.spentMicro} + ${table.reservedMicro} + ${micro} <= COALESCE(${table.capMicro}, ${defaultCapMicro()})`,
    ))
    .returning({ spentMicro: table.spentMicro, reservedMicro: table.reservedMicro, capMicro: table.capMicro });

  if (updated.length > 0) {
    const row = updated[0]!;
    return {
      ok: true,
      state: { period, spentMicro: row.spentMicro, reservedMicro: row.reservedMicro, capMicro: row.capMicro ?? defaultCapMicro() },
    };
  }

  return { ok: false, state: await readState(customerId, period) };
}

/** Releases a reservation and records the actual cost. A failed call settles at zero. */
export async function settleGrowthSpend(
  customerId: string,
  reservedMicro: number,
  actualMicro: number,
  now?: Date,
): Promise<GrowthBudgetState> {
  const period = growthPeriod(now);
  const table = schema.growthSpend;
  await db.update(table)
    .set({
      reservedMicro: sql`GREATEST(${table.reservedMicro} - ${reservedMicro}, 0)`,
      spentMicro: sql`${table.spentMicro} + ${Math.max(0, Math.round(actualMicro))}`,
    })
    .where(and(eq(table.customerId, customerId), eq(table.period, period)));

  return readState(customerId, period);
}

export async function getGrowthSpend(customerId: string, now?: Date): Promise<GrowthBudgetState> {
  return readState(customerId, growthPeriod(now));
}
