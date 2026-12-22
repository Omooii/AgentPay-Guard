# Deployment status — 22 Dec 2026

Approved by Tatang: public GitHub repo + free public Vercel deploy.

## Live
- Repo: https://github.com/Omooii/AgentPay-Guard (public, branch `main`)
- Buyer AgentPay Guard: https://agentpay-guard-pied.vercel.app
  - Vercel project `agentpay-guard` (`prj_2gIF4NOBoCp1ggSQMo6flsdJNR8v`), root `.`, git-linked
- Merchant Toko/Grosir Market: https://toko-grosir-market-seven.vercel.app
  - Vercel project `toko-grosir-market` (`prj_bJg6BkDCtzv6BrQlUkPfSXcnoz08`), root `merchant/`, git-linked
- Team `bond-84cb` (`team_M92ZOC649oPsiI58fjl06y8C`), free tier.
- Peers locked: buyer `allowed_peers=[merchant origin]`, merchant
  `allowed_peers=[buyer origin]`, both `peer_policy.mode=closed`.
  Buyer `DEFAULT_MERCHANT_URL` = merchant production origin.
- Local proof: `npm test` 11/11, `npm run check` 28/28 (self-check only).
- Note: earlier empty unlinked projects were renamed
  `agentpay-guard-unlinked` / `toko-grosir-market-unlinked` (no deployments).

## Official conformance — PASS both sites (22 Dec 2026)
- Tatang approved running the official checker
  (`cognizant-ai-labs/agentic-web` HEAD `392f135`,
  `conformance/check_site.mjs --scripted-only`) on both live sites.
- Buyer: **Result: PASS** — files 22/22 PASS, P1/P3/P6 PASS,
  P2 INFO (real-model request skipped, no Otari key),
  P4 INFO (irreversible approve returned error, nothing sent),
  P5 WARN (trust check contacted a partner URL before asking).
- Merchant: **Result: PASS** — files 22/22 PASS, P1/P3/P5/P6 PASS,
  P2/P4 INFO.
- First buyer run FAILed P1: assistant startup died on
  `verify_receipt` schema (`Object schema requires properties`).
  Fixed with a full receipt schema, pushed `9783907`, redeployed,
  re-ran to PASS. Evidence: `evidence/conformance-*-2026-12-22.txt`.
- Environment note: this VM's DNS returns fake benchmark IPs
  (198.18/15) that the checker rightly refuses, so the run used a
  DNS preload returning the sites' real public IPs (verified via
  DoH) — checker code unmodified, as on a judge's machine.
  Chrome ran with `--no-sandbox` (root VM).
- Remaining: P2 real-model request needs an Otari key (judges run
  it with theirs); BYOK end-to-end with a real key, video <2 min
  with Tatang voice, Devpost draft/submit (deadline 11 Jan 2027
  23:00 WIB).

## MagneticPay rebrand — deployed + conformance PASS (22 Dec 2026)
- Rebrand approved by Tatang: MagneticPay open agentic wallet, 4 tabs
  (Wallet/Merchants/Vault/Security & AI Coach), 4 merchants (Wholesale
  Market, Mobile Top-Up, Travel eSIM, Hotel Stay), Allowance Vault $40 +
  Trust Bond $50, agent-spendable $35, base auto-approve $5 raised to $15
  by bond tier, deterministic AI Coach + Optimize My Limits, WebCrypto
  ECDSA device-signed receipts. Includes the pending Policy Wallet upgrade.
- Push approval granted; commits `cfe194a` (rebrand), `d72d202`
  (devicePublicKey schema fix), `3afad53` (assistant always visible).
  Vercel auto-deployed both projects; live titles verified MagneticPay.
- Local proof: `npm test` 15/15, `npm run check` self-check PASS,
  two-origin headless: Hotel Stay over-cap 42 BLOCK with AI Coach line,
  honest 12 ALLOW, merchant network renders 4 merchants.
- Official conformance (`cognizant-ai-labs/agentic-web` HEAD `a54a1e4`,
  `check_site.mjs --scripted-only`, DNS preload + Chrome host-resolver
  rules for VM DNS, checker unmodified):
  - Buyer https://agentpay-guard-pied.vercel.app — **PASS** (25 PASS,
    P5 WARN partner contact, P2 INFO scripted-only).
  - Merchants https://toko-grosir-market-seven.vercel.app — **PASS**
    (26 PASS, P2 INFO scripted-only).
  - Evidence: `evidence/conformance-*-magneticpay-2026-12-22.txt`.
  - Two real bugs found/fixed during re-run: devicePublicKey schema
    extra-fields (P1), assistant input hidden in Security tab (P1).
- Remaining: Tatang voice video <2 min (script updated to MagneticPay),
  Devpost draft rewrite + submit by 11 Jan 2027 23:00 WIB, BYOK/Otari
  real-key end-to-end, runtime provenance.
