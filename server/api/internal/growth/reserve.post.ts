import { z } from "zod";
import { reserveGrowthSpend } from "~~/server/utils/growth-budget";
import { requireInternalRequest } from "~~/server/utils/internal-api";

const bodySchema = z.object({
  customerId: z.string().min(1).max(128),
  micro: z.number().int().min(0).max(1_000_000_000_000),
});

export default defineEventHandler(async (event) => {
  requireInternalRequest(event);
  const { customerId, micro } = await readValidatedBody(event, bodySchema.parse);
  return reserveGrowthSpend(customerId, micro);
});
