# MagneticPay — Open Agentic Wallet

**No receipt, no payment.** An open agentic wallet for the Cognizant Open
Agentic Web Challenge (deadline 11 Jan 2027 23:00 WIB), plus four merchants
on a second agentic website. Simulated `USDT-TEST` only — no real money,
no connect-wallet, no deposit, no swap, no card.

## MagneticPay (buyer, this folder) — 4 tabs

- **Wallet** — $125.00 simulated balance, Receive (test top-up) / Send
  (agent checkout), Live Security Feed of every ALLOW/BLOCK, signed receipts.
- **Merchants** — Wholesale Market, Mobile Top-Up, Travel eSIM, Hotel Stay.
  Each publishes its own catalog and `invoice.json?merchant=…` on the
  merchant origin. Honest vs attack variants (Tampered, Replay, Expired,
  Over Cap, Unknown merchant) are fetched cross-origin and decided in a
  two-panel Merchant → MagneticPay view; raw JSON hides behind a toggle.
- **Vault** — Allowance Vault ($40 locked safe) + Trust Bond ($50 dispute
  guarantee) leave $35 agent-spendable. Base auto-approve cap is $5; a $50
  Trust Bond raises it to $15 ($25 → $10). The bond is a risk limit, not
  on-chain stake or yield.
- **Security & AI** — policy caps, allowlist, nonce/replay log, merchant
  manifest SHA-256 fingerprint, WebCrypto ECDSA P-256 device signing of
  receipts, and the **AI Coach**: deterministic plain-language risk
  explanations and "Optimize My Limits" with no API key, plus optional
  BYOK / Mozilla Otari for a live LLM (key goes only to your router).

Before approval, MagneticPay runs trust checks on the merchant origin
(manifest/CORS/network/bridge), then evaluates the invoice: allowlist,
currency, amount-vs-items, auto-approve cap, daily cap, balance,
agent-spendable, expiry, freshness, nonce replay. Deny by default.
Approval is visitor-confirmed and irreversible; it creates a SHA-256
trust receipt, device-signed via WebCrypto, that anyone can re-verify.

## Merchants (`merchant/`)

Wholesale Market (tampered-amount risk), Mobile Top-Up (replay),
Travel eSIM (unknown-merchant phishing), Hotel Stay (over-cap/expired).
Catalogs at `invoice.json?catalog=<id>`, invoices at
`invoice.json?merchant=<id>&variant=<variant>`.

## Run locally (two origins, cross-site)

```bash
npm test            # 15 tests: policy, 4 merchants, attacks, vault/bond, coach, receipt
npm run check       # conformance self-check (official checker still required on public URLs)
npm run serve       # buyer http://127.0.0.1:8081/  merchants http://127.0.0.1:8082/
```

## Deploy (free)

Two static projects so cross-site is real: buyer root `.`, merchants root
`merchant/` (Vercel `api/invoice.js` serves `invoice.json` with CORS).
Live URLs and conformance status: `DEPLOYMENT-STATUS.md`. Network IDs
(`agentpay_guard`, `toko_grosir_market`) are kept from the pre-rebrand
build for conformance stability; the product brand is MagneticPay.

## Layout

- `guard-core.js` — pure policy, vault/bond, AI Coach, receipt logic.
- `script.js` / `site-actions.js` — wallet UI + agent actions
  (`get_guard_state`, `check_merchant_trust`, `fetch_and_evaluate_invoice`,
  `verify_receipt`, `approve_payment` irreversible).
- `merchant/invoice.js` — four merchants, catalogs, attack variants.
- `template/` — reusable invoice-guard template for other agentic sites.
- `JUDGE-CRITERIA.md` — criteria map, evidence, gaps.

## Honest limits

Settlement is simulated and labelled. The receipt proves the decision,
its checks and the device signature — not a blockchain payment. Official
conformance must PASS on the public URLs after every deploy.
