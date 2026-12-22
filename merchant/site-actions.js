import { App } from "./script.js";

export function registerSiteActions(actions) {
  actions.register({
    name: "get_merchant_state",
    description: "Read MagneticPay merchants (Wholesale Market, Mobile Top-Up, Travel eSIM, Hotel Stay), catalogs, currency and invoice variants.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => App.page.getState(),
  });
  actions.register({
    name: "get_invoice",
    description: "Issue a fresh agent-readable invoice for a merchant. Variant normal is honest; tampered/replay/expired/overcap/stranger are attack demos for buyer guards.",
    effect: "read",
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: { variant: { type: "string", enum: ["normal", "tampered", "replay", "expired", "overcap", "stranger"] },
        merchant: { type: "string", enum: ["wholesale-market", "mobile-topup", "travel-esim", "hotel-stay"] } },
    },
    execute: (args) => App.page.getInvoice(args?.variant || "normal", args?.merchant || undefined),
  });
}
export { registerSiteActions as registerActions };
