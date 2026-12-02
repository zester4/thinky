import { defineTool } from "eve/tools";
import { z } from "zod";
import { getGrowthCustomerSpend } from "../../../lib/growth-engine.js";

export default defineTool({
  description:
    "Show this customer's Growth Engine spend for the current month: spent, reserved for calls in flight, the cap, and what remains. Check it before a bulk prospecting run and when the user asks what the research has cost.",
  inputSchema: z.object({}),
  outputSchema: z.object({
    success: z.boolean(),
    period: z.string().optional(),
    spentUsd: z.number().optional(),
    reservedUsd: z.number().optional(),
    capUsd: z.number().optional(),
    remainingUsd: z.number().optional(),
    error: z.string().optional(),
  }),
  async execute(_input, ctx) {
    const customerId = ctx.session?.auth?.current?.principalId;
    if (!customerId) {
      return { success: false, error: "No signed-in customer, so there is no spend to show." };
    }

    try {
      const spend = await getGrowthCustomerSpend(customerId);
      return { success: true, ...spend };
    }
    catch (error) {
      if (ctx.abortSignal.aborted) throw error;
      return {
        success: false,
        error: error instanceof Error ? error.message : "Could not read Growth Engine spend.",
      };
    }
  },
});
