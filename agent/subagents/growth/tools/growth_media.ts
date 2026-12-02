import { defineTool } from "eve/tools";
import { z } from "zod";
import { callGrowthTool, extractMediaUrls } from "../../../lib/growth-engine.js";

export default defineTool({
  description:
    "Run an asynchronous media generation task through treg (images, video, audio) and wait for it to finish. Requires a maxCostUsd ceiling. Tell the user the expected cost before starting one. Returns the media file URLs when the task succeeds.",
  inputSchema: z.object({
    toolId: z.string().describe("The media generation endpoint ID, found with growth_search."),
    data: z.record(z.string(), z.unknown()).optional().describe("The generation request body (prompt, size, duration, and so on)."),
    maxCostUsd: z.number().positive().describe("Spending ceiling for this task in USD. Refused before treg is contacted if the monthly cap cannot cover it."),
    timeoutSeconds: z.number().int().min(30).max(300).optional().default(180).describe("How long to wait for the task to finish."),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    mediaUrls: z.array(z.string()).optional(),
    callId: z.string().optional(),
    costUsd: z.number().optional(),
    budget: z.object({ period: z.string(), spentUsd: z.number(), reservedUsd: z.number(), capUsd: z.number(), remainingUsd: z.number() }).optional(),
    budgetExceeded: z.boolean().optional(),
    error: z.string().optional(),
  }),
  async execute({ toolId, data, maxCostUsd, timeoutSeconds }, ctx) {
    try {
      const customerId = ctx.session?.auth?.current?.principalId;

      const result = await callGrowthTool({
        toolId,
        method: "POST",
        data,
        maxCostUsd,
        awaitAsync: true,
        asyncTimeoutSeconds: timeoutSeconds,
        customerId,
        signal: ctx.abortSignal,
      });

      return {
        success: result.success,
        mediaUrls: result.success ? extractMediaUrls(result.data) : undefined,
        callId: result.callId,
        costUsd: result.costUsd,
        budget: result.budget,
        budgetExceeded: result.budgetExceeded,
        error: result.error,
      };
    }
    catch (error) {
      if (ctx.abortSignal.aborted) throw error;
      return {
        success: false,
        error: error instanceof Error ? error.message : "Media task failed",
      };
    }
  },
});
