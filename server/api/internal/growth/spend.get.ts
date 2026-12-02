import { z } from "zod";
import { getGrowthSpend } from "~~/server/utils/growth-budget";
import { requireInternalRequest } from "~~/server/utils/internal-api";

const querySchema = z.object({ customerId: z.string().min(1).max(128) });

export default defineEventHandler(async (event) => {
  requireInternalRequest(event);
  const { customerId } = await getValidatedQuery(event, querySchema.parse);
  return getGrowthSpend(customerId);
});
