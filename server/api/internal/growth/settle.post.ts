import { z } from "zod";
import { settleGrowthSpend } from "~~/server/utils/growth-budget";
import { requireInternalRequest } from "~~/server/utils/internal-api";

const bodySchema = z.object({
  customerId: z.string().min(1).max(128),
  reservedMicro: z.number().int().min(0).max(1_000_000_000_000),
  actualMicro: z.number().int().min(0).max(1_000_000_000_000),
});

export default defineEventHandler(async (event) => {
  requireInternalRequest(event);
  const { customerId, reservedMicro, actualMicro } = await readValidatedBody(event, bodySchema.parse);
  return settleGrowthSpend(customerId, reservedMicro, actualMicro);
});
