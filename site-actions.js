import { App } from "./script.js";
import { verifyReceipt } from "./guard-core.js";

export function registerSiteActions(actions) {
  actions.register({
    name: "get_guard_state",
    description: "Read guard policy (allowlist, caps, currency), spent today, receipts, and last trust/invoice evaluation.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => App.page.getState(),
  });
  actions.register({
    name: "check_merchant_trust",
    description: "Run AgentScope trust checks (manifest/CORS/network/bridge) on a merchant site URL before trusting its invoices.",
    effect: "read",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["url"],
      properties: { url: { type: "string", description: "Merchant site base URL." } },
    },
    execute: (args) => App.page.checkMerchantTrust(args.url),
  });
  actions.register({
    name: "fetch_and_evaluate_invoice",
    description: "Fetch an invoice cross-origin from the merchant site and evaluate it against allowlist, caps, expiry, amount-vs-items and replay rules. Returns ALLOW or BLOCK with reasons. Variant normal is honest; others are attack demos.",
    effect: "read",
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: {
        url: { type: "string", description: "Merchant site base URL. Defaults to the configured merchant." },
        variant: { type: "string", enum: ["normal", "tampered", "replay", "expired", "overcap", "stranger"] },
      },
    },
    execute: (args) => App.page.fetchAndEvaluate(args?.url, args?.variant || "normal"),
  });
  actions.register({
    name: "verify_receipt",
    description: "Verify a trust receipt hash independently. Returns valid true only if no field was tampered with.",
    effect: "read",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["receipt"],
      properties: {
        receipt: {
          type: "object", description: "Trust receipt JSON (agentpay-trust-receipt/v1).",
          additionalProperties: false,
          required: ["type", "invoiceId", "merchantId", "amount", "currency", "nonce", "decision", "checks", "invoiceHash", "policy", "approvedAt", "settlement", "receiptHash"],
          properties: {
            type: { type: "string" },
            invoiceId: { type: "string" },
            merchantId: { type: "string" },
            amount: { type: "number" },
            currency: { type: "string" },
            nonce: { type: "string" },
            decision: { type: "string" },
            checks: { type: "array", items: { type: "string" } },
            invoiceHash: { type: "string" },
            policy: {
              type: "object", additionalProperties: false,
              required: ["currency", "perPaymentCap", "dailyCap", "allowedMerchants"],
              properties: {
                currency: { type: "string" },
                perPaymentCap: { type: "number" },
                dailyCap: { type: "number" },
                allowedMerchants: { type: "array", items: { type: "string" } },
              },
            },
            approvedAt: { type: "string" },
            settlement: { type: "string" },
            receiptHash: { type: "string" },
          },
        },
      },
    },
    execute: async (args) => ({ valid: await verifyReceipt(args.receipt) }),
  });
  actions.register({
    name: "approve_payment",
    description: "Approve the last ALLOW invoice after visitor confirmation and create a verifiable trust receipt. Test units only; no real money moves. Refuses when the evaluation is BLOCK.",
    effect: "irreversible",
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: { invoiceId: { type: "string", description: "Must match the evaluated invoice id." } },
    },
    execute: (args) => App.page.approvePayment(args || {}),
  });
}
export { registerSiteActions as registerActions };
