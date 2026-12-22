# AgentPay Guard + Trust Receipt

**No receipt, no payment.** Two open agentic websites for the Cognizant
Open Agentic Web Challenge (deadline 11 Jan 2027 23:00 WIB):

- **Buyer — AgentPay Guard** (this folder): before an agent pays, it runs
  AgentScope trust checks on the merchant origin (manifest/CORS/network/
  bridge), fetches the invoice cross-origin, and evaluates it against the
  buyer's allowlist, per-payment cap, daily cap, expiry, freshness,
  amount-vs-items and nonce-replay rules. Attacks are **BLOCK**ed with exact
  reasons. Approval (visitor-confirmed, irreversible action) creates a
  SHA-256 **trust receipt** that anyone can re-verify.
- **Merchant — Toko/Grosir Market** (`merchant/`): a demo wholesale market (toko grosir) issuing
  agent-readable invoices at `invoice.json?variant=…`, plus labelled attack
  variants (tampered amount, replay nonce, expired, over-cap, unknown
  merchant) so the guard's blocking is demonstrable, not claimed.

Test stablecoin units only (`USDT-TEST`). No real money, wallet, card, or
API key is ever used. The LLM is the visitor's own (BYOK/Otari panel from
the browser runtime); deterministic guard logic runs without any key.

## Run locally (two origins, cross-site)

```bash
npm test            # 11 tests: policy, attacks, caps, receipt, template, alignment
npm run check       # conformance self-check, 28 checks (official checker still required)
npm run serve       # buyer http://127.0.0.1:8081/  merchant http://127.0.0.1:8082/
```

Open the buyer, pick a scenario. Honest invoice → ALLOW → approve →
receipt. Every attack variant → BLOCK with reasons.

## Deploy (free)

Two separate static projects so cross-site is real, not same-origin theatre:

- Merchant: root directory `merchant/` (Vercel: `api/invoice.js` serves
  `invoice.json`; `vercel.json` rewrites + CORS). Cloudflare Pages needs an
  equivalent Pages Function for the invoice endpoint.
- Buyer: root directory `.` excluding `merchant/`, `tests/`, `tools/`,
  `evidence/`. After the merchant URL exists, set it as the buyer default
  merchant, add the merchant origin to `allowed_peers`, and reference the
  merchant network in the buyer agent's tools for agent-to-agent calls.

## Layout

- `guard-core.js` — pure policy + receipt logic (browser and Node).
- `script.js` / `site-actions.js` — buyer page + agent actions
  (`get_guard_state`, `check_merchant_trust`, `fetch_and_evaluate_invoice`,
  `approve_payment` irreversible). Bridge shares read-only actions only;
  approval is never shared cross-site.
- `merchant/invoice.js` — invoice issuer + attack variants.
- `runtime/` — browser agent runtime from the AgentScope foundation
  (provenance to confirm before submission; see SPIKE-2026-12-22.md).
- `tests/check.mjs` — deterministic test suite.
- `template/` — reusable invoice-guard template (policy example, invoice schema).
- `JUDGE-CRITERIA.md` — criteria map, evidence, gaps, readiness.

## Honest limits

Settlement is simulated and labelled. The receipt proves the decision and
its checks, not a blockchain payment. Official conformance checker still
must PASS on the public URLs before submission.
