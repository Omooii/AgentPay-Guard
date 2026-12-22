import { App } from "../script.js";

// Shared cross-site (read-only). Approval/receipt creation is never shared:
// only the buyer visitor, on the buyer origin, can approve.
export function registerSiteActions(actions) {
  actions.register({
    name: "get_guard_state",
    description: "Read MagneticPay wallet policy, caps and receipts (read-only).",
    effect: "read",
    callerOrigins: ["*"],
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => App.page.getState(),
  });
  actions.register({
    name: "check_merchant_trust",
    description: "Run AgentScope trust checks on a merchant URL (read-only).",
    effect: "read",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object", additionalProperties: false, required: ["url"],
      properties: { url: { type: "string" } },
    },
    execute: (args) => App.page.checkMerchantTrust(args.url),
  });
}
export { registerSiteActions as registerActions };
