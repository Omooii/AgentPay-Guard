# Reusable Invoice Guard Template

Copy `../guard-core.js` (dependency-free, browser + Node), then:

1. Set your policy from `policy.example.json` — caps and merchant allowlist
   are the buyer's, never the merchant's.
2. Merchants publish invoices matching `invoice.schema.json` as JSON with
   CORS (`Access-Control-Allow-Origin`) so buyer agents can fetch cross-origin.
3. Evaluate before approval: `evaluateInvoice(invoice, policy, seenNonces, spentToday)`.
   Deny by default — any failed check is a BLOCK with a reason.
4. On human-confirmed approval, `buildReceipt(...)` and store the nonce.
   Anyone can re-check with `verifyReceipt(receipt)`.
5. Run `npm run check` in the parent folder for the conformance self-check
   (manifest/network/actions/BYOK/CORS alignment for both sites).

Honest limits: this template proves the decision, not settlement. Wire it to
a real payment rail only with the same consent + receipt discipline, and label
test units as test units.
