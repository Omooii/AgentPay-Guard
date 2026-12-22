import { App } from "../script.js";

// Merchant shares read-only invoice issuing with any buyer site.
export function registerSiteActions(actions) {
  actions.register({
    name: "get_merchant_state",
    description: "Read MagneticPay Merchants identity, catalog and invoice variants.",
    effect: "read",
    callerOrigins: ["*"],
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => App.page.getState(),
  });
  actions.register({
    name: "get_invoice",
    description: "Issue a fresh agent-readable invoice (normal honest; attack variants are labelled demos).",
    effect: "read",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: { variant: { type: "string", enum: ["normal", "tampered", "replay", "expired", "overcap", "stranger"] } },
    },
    execute: (args) => App.page.getInvoice(args?.variant || "normal"),
  });
}
export { registerSiteActions as registerActions };
