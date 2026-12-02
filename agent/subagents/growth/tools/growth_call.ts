import { defineTool } from "eve/tools";
import { z } from "zod";
import { callGrowthTool } from "../../../lib/growth-engine.js";

export default defineTool({
  description:
    "Execute any tool in the Growth Engine catalog by its tool ID (e.g., 'treg.people.email.find', 'treg.people.search', 'treg.google.serp.organic', 'treg.companies.enrich'). Returns provider results and settled cost tracking.",
  inputSchema: z.object({
    toolId: z
      .string()
      .describe(
        "The tool endpoint ID to call, discovered from growth_search or growth_inspect.",
      ),
    method: z
      .enum(["GET", "POST", "PUT", "DELETE"])
      .optional()
      .describe("HTTP method to use. Defaults to POST if data is provided, otherwise GET."),
    query: z
      .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
      .optional()
      .describe("Query parameters to pass to the endpoint (for GET requests or query strings)."),
    data: z
      .record(z.string(), z.unknown())
      .optional()
      .describe("JSON body data to send to the endpoint (for POST/PUT requests)."),
    maxCostUsd: z
      .number()
      .positive()
      .optional()
      .describe("Optional spending ceiling in USD for this call (e.g. 0.50). Refuses call if reservation exceeds it."),
    idempotencyKey: z
      .string()
      .optional()
      .describe("Optional unique idempotency key to prevent paying twice on retries (cached for 24h)."),
    awaitAsync: z
      .boolean()
      .optional()
      .default(false)
      .describe("If true, automatically polls asynchronous generation tasks (video-gen, image-gen, 202 status) until completion."),
    asyncTimeoutSeconds: z
      .number()
      .int()
      .positive()
      .optional()
      .describe("Maximum seconds to wait for asynchronous polling (default 180s)."),
    stopOnFirstMiss: z
      .boolean()
      .optional()
      .describe("For routed tools: if true, stops waterfall at first provider miss rather than falling forward, saving money."),
    strictFilters: z
      .boolean()
      .optional()
      .describe("For routed tools: if true, rejects with unbilled 422 error if a provider cannot satisfy all requested filters."),
    noCache: z
      .boolean()
      .optional()
      .describe("If true, bypasses the 10% cached response and forces a live request upstream."),
    verify: z
      .boolean()
      .optional()
      .describe("For supported routed people/contact endpoints, verify email or phone results in the same call. Phone verification checks line status, not that the number belongs to the person."),
    domainMatch: z
      .enum(["strict"])
      .optional()
      .describe("For routed email finding, continue past off-domain matches to prefer an address matching the requested domain; each provider attempt may cost money."),
    complete: z
      .boolean()
      .optional()
      .describe("For routed endpoints, continue the provider waterfall until the result satisfies the endpoint's completion contract."),
    prefer: z
      .array(z.string())
      .optional()
      .describe("Optional provider IDs to prefer when continuing a routed call, for example providers named in _treg.paging."),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    toolId: z.string(),
    httpStatus: z.number(),
    servedBy: z.string().optional(),
    costUsd: z.number().optional(),
    costMicro: z.number().optional(),
    callId: z.string().optional(),
    cached: z.boolean().optional(),
    replayed: z.boolean().optional(),
    domainMatch: z.boolean().optional(),
    advice: z.string().optional(),
    ignoredFilters: z.array(z.string()).optional(),
    ownKeyFallback: z.boolean().optional().describe("True when treg served the call on the team's own provider key after a catalog key failed. Check before treating it as a catalog cost."),
    paymentRequired: z.boolean().optional(),
    budgetExceeded: z.boolean().optional().describe("True when the monthly cap blocked the call. Nothing was sent to treg."),
    budget: z.object({
      period: z.string(),
      spentUsd: z.number(),
      reservedUsd: z.number(),
      capUsd: z.number(),
      remainingUsd: z.number(),
    }).optional().describe("Month-to-date spend after this call. Use remainingUsd to decide whether a bulk loop can continue."),
    data: z.unknown().optional(),
    error: z.string().optional(),
  }),
  async execute(
    {
      toolId,
      method,
      query,
      data,
      maxCostUsd,
      idempotencyKey,
      awaitAsync,
      asyncTimeoutSeconds,
      stopOnFirstMiss,
      strictFilters,
      noCache,
      verify,
      domainMatch,
      complete,
      prefer,
    },
    ctx,
  ) {
    try {
      const customerId = ctx.session?.auth?.current?.principalId;

      const result = await callGrowthTool({
        toolId,
        method,
        query,
        data,
        maxCostUsd,
        idempotencyKey,
        awaitAsync,
        asyncTimeoutSeconds,
        stopOnFirstMiss,
        strictFilters,
        noCache,
        verify,
        domainMatch,
        complete,
        prefer,
        customerId,
        signal: ctx.abortSignal,
      });

      return {
        success: result.success,
        toolId: result.toolId,
        httpStatus: result.httpStatus,
        servedBy: result.servedBy,
        costUsd: result.costUsd,
        costMicro: result.costMicro,
        callId: result.callId,
        cached: result.cached,
        replayed: result.replayed,
        domainMatch: result.domainMatch,
        advice: result.advice,
        ignoredFilters: result.ignoredFilters,
        ownKeyFallback: result.ownKeyFallback,
        paymentRequired: result.paymentRequired,
        budgetExceeded: result.budgetExceeded,
        budget: result.budget,
        data: result.data,
        error: result.error,
      };
    } catch (error) {
      if (ctx.abortSignal.aborted) throw error;
      return {
        success: false,
        toolId,
        httpStatus: 500,
        error: error instanceof Error ? error.message : `Failed to execute tool '${toolId}'`,
      };
    }
  },
});
