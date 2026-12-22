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

## Not yet done
- Official conformance checker (`cognizant-ai-labs/agentic-web`,
  `conformance/check_site.mjs`) NOT run: needs Tatang explicit approval
  to run that official checker code. Self-check PASS is not official PASS.
- BYOK end-to-end with a real key, video <2 min with Tatang voice,
  Devpost draft/submit (deadline 11 Jan 2027 23:00 WIB).
