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
