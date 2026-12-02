import { bigint, primaryKey, pgTable, text } from "drizzle-orm/pg-core";

/**
 * Growth Engine (treg) spend for one customer in one calendar month. Amounts are integer
 * micro-dollars (1 USD = 1,000,000). `reservedMicro` holds the worst case of calls in flight so
 * concurrent calls cannot overspend the cap. A null `capMicro` uses the GROWTH_MONTHLY_CAP_USD default.
 */
export const growthSpend = pgTable("growth_spend", {
  customerId: text("customer_id").notNull(),
  period: text("period").notNull(),
  spentMicro: bigint("spent_micro", { mode: "number" }).notNull().default(0),
  reservedMicro: bigint("reserved_micro", { mode: "number" }).notNull().default(0),
  capMicro: bigint("cap_micro", { mode: "number" }),
}, (table) => [
  primaryKey({ columns: [table.customerId, table.period] }),
]);
