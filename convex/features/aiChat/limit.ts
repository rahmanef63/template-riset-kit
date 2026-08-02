import { internalMutation } from "../../_generated/server";
import { enforceRateLimit, HOUR_MS } from "../../_shared/rateLimit";

// Rate-limit hop for the public, unauthed AI chat action (a paid Anthropic
// call). The action runs in the node runtime and has no ctx.db, so it calls
// this default-runtime mutation via ctx.runMutation before hitting the API.
//
// The fab has no stable visitor identity, so we bound absolute cost with a
// single global window. ponytail: global cap; add a visitorId arg here + a
// per-visitor key if you need per-user fairness instead of a shared budget.
export const checkRateLimit = internalMutation({
  args: {},
  handler: async (ctx) => {
    await enforceRateLimit(ctx, "aichat:__global__", 120, HOUR_MS);
  },
});
