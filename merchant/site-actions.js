import { App } from "./script.js";

export function registerSiteActions(actions) {
  actions.register({
    name: "get_merchant_state",
    description: "Read Toko/Grosir Market merchant identity, catalog, currency and invoice variants.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => App.page.getState(),
  });
  actions.register({
    name: "get_invoice",
    description: "Issue a fresh agent-readable invoice. Variant normal is the honest invoice; tampered/replay/expired/overcap/stranger are attack demos for buyer guards.",
    effect: "read",
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: { variant: { type: "string", enum: ["normal", "tampered", "replay", "expired", "overcap", "stranger"] } },
    },
    execute: (args) => App.page.getInvoice(args?.variant || "normal"),
  });
}
export { registerSiteActions as registerActions };
