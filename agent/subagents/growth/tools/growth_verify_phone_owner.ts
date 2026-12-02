import { defineTool } from "eve/tools";
import { z } from "zod";
import { callGrowthTool } from "../../../lib/growth-engine.js";

export default defineTool({
  description:
    "Check that a phone number belongs to a named person, not just that the line is live (use growth_find_phone for that). Routed through treg's millionphones.people.contact.verify. Only use it when the user has a lawful reason to contact the person.",
  inputSchema: z.object({
    phone: z.string().min(6).describe("Phone number in international format, e.g. '+233244123456'."),
    fullName: z.string().optional().describe("The person's full name, as it should appear on the number."),
    email: z.string().optional().describe("A known email address for the person, to strengthen the match."),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    ownershipVerdict: z.string().optional().describe("The provider's verdict on whether the number belongs to the person, when it reports one."),
    costUsd: z.number().optional(),
    budget: z.object({ period: z.string(), spentUsd: z.number(), reservedUsd: z.number(), capUsd: z.number(), remainingUsd: z.number() }).optional(),
    budgetExceeded: z.boolean().optional(),
    data: z.unknown().optional(),
    error: z.string().optional(),
  }),
  async execute({ phone, fullName, email }, ctx) {
    try {
      const customerId = ctx.session?.auth?.current?.principalId;

      // Field names follow the provider's catalog input. Confirm them with growth_inspect on first use.
      const payload: Record<string, unknown> = { phone_number: phone };
      if (fullName) payload.full_name = fullName;
      if (email) payload.email = email;

      const result = await callGrowthTool({
        toolId: "millionphones.people.contact.verify",
        method: "POST",
        data: payload,
        customerId,
        signal: ctx.abortSignal,
      });

      if (!result.success) {
        return {
          success: false,
          costUsd: result.costUsd,
          budgetExceeded: result.budgetExceeded,
          budget: result.budget,
          error: result.error,
        };
      }

      let ownershipVerdict: string | undefined;
      if (result.data && typeof result.data === "object") {
        const body = result.data as Record<string, unknown>;
        const tregMeta = (body._treg as Record<string, unknown>) || {};
        const verification = tregMeta.verification as Record<string, unknown> | undefined;
        const output = (body.output || body) as Record<string, unknown>;
        const verdict = verification?.verdict ?? output.verdict ?? output.status;
        if (typeof verdict === "string") ownershipVerdict = verdict;
      }

      return {
        success: true,
        ownershipVerdict,
        costUsd: result.costUsd,
        budget: result.budget,
        data: result.data,
      };
    }
    catch (error) {
      if (ctx.abortSignal.aborted) throw error;
      return {
        success: false,
        error: error instanceof Error ? error.message : "Failed to verify phone ownership",
      };
    }
  },
});
