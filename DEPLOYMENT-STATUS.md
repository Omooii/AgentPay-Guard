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

## Optional assistant + easy reach — deployed + conformance PASS (22 Dec 2026)
- User reported live page looked like an error / hard to reach: red
  "API key required" badge, open key settings, demo buried in tabs.
- Fix (`8316fd1`): assistant labelled optional on both sites,
  deterministic AI Coach/mode is the stated default ("no API key
  needed"), neutral green badge instead of the red error badge,
  greeting explains deterministic default, key settings collapsed
  under "Optional LLM settings" (runtime auto-open overridden).
- Easy reach (`2935b8a`): first-screen one-tap demo in the hero —
  big red "Hotel bill too high → watch BLOCK" (42 over 15 cap) and
  big green "Honest hotel bill → watch ALLOW" (12) buttons, both
  visible on a 390px phone first screen (screenshot
  `evidence/magneticpay-first-screen-mobile.png`, local only);
  thumb targets >=48-72px (chips 52, bottom nav 52, demo 68-72).
  One tap selects Hotel Stay, opens Merchants, fetches cross-origin,
  shows verdict + AI Coach. No settings anywhere in the path.
- Local proof: `npm test` 17/17, self-check PASS, headless mobile
  first screen + Hotel over-cap BLOCK coach line verified.
- Live verified new version on both Vercel URLs (fetched 22 Dec
  02:44 UTC): one-tap demo, deterministic-default text, optional
  assistant, collapsed settings; no "API key required" text.
- Official conformance re-run (HEAD `a54a1e4`, `--scripted-only`,
  DNS preload + Chrome host-resolver, checker unmodified): buyer
  **PASS** (25 PASS, P5 WARN, P2/P4 INFO), merchants **PASS**
  (26 PASS). Checker typed its stand-in key into the collapsed
  settings, proving the disclosure still opens for BYOK/Otari.
  First buyer attempt failed P1 on a page-load timeout
  (net::ERR_TIMED_OUT, file checks all PASS); immediate re-run PASS.
  Evidence: `evidence/conformance-*-optional-easyreach-2026-12-22.txt`.

## Judge-polish fixes — deployed + conformance PASS (22 Dec 2026)
- Fixes (`5707c19`): Optimize My Limits numbers consistent (bond tier
  ceiling 15, recommended per-payment cap 12, effective auto-approve
  12); Ask MagneticPay contrast fixed (white/cyan on dark); legacy
  toko-grosir labels explained in English ("Wholesale Market legacy
  cross-origin endpoint"); guard FAIL checks open, PASS folded into
  accordion. Local: tests 18/18, receipt export/verify proven, footer
  links all 200 both sites.
- Official conformance re-run approved by Tatang (HEAD `a54a1e4`,
  `--scripted-only`, checker unmodified, DNS preload + Chrome
  host-resolver for VM DNS): buyer **PASS** (25 PASS, P5 WARN partner,
  P2 INFO), merchants **PASS** (26 PASS, P2 INFO).
  Evidence: `evidence/conformance-*-judgepolish-2026-12-22.txt`.

## Dark confirm modal + Devpost assets (22 Dec 2026)
- Native `window.confirm()` removed from buyer page: approve, apply
  recommended limits, and demo reset now use a dark in-app `<dialog>`
  modal ("Confirm & Sign Receipt" / "Cancel", Cancel focused first,
  backdrop/Esc cancels, fail-closed if dialog unsupported).
- Extra bottom clearance (body padding-bottom 132px, footer 96px,
  assistant scroll-margin 110px) so the fixed bottom nav cannot cover
  the Ask MagneticPay / Developer controls at page end.
- Local proof: `npm test` 19/19, self-check PASS, headless two-origin
  flow: Hotel 42 BLOCK (3 FAIL open, 10 passed folded), honest 12
  ALLOW, modal Cancel = 0 receipts, Confirm = signed receipt created,
  0 native dialogs, trust 10/10, WebCrypto PASS.
- Devpost screenshots (local, binary not in snapshot push):
  `evidence/devpost-1-hero.png` … `devpost-6-security-trust.png`.
- Script + copy-paste draft saved outside repo:
  `../MAGNETICPAY-VIDEO-SCRIPT-1M45.md`,
  `../MAGNETICPAY-DEVPOST-COPYPASTE.md`. NOT submitted.
