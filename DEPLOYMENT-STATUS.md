# Deployment status — 22 Dec 2026

Approved by Tatang: public GitHub repo + free public Vercel deploy.

## Done
- Vercel team `bond-84cb` (`team_M92ZOC649oPsiI58fjl06y8C`).
- Project `toko-grosir-market` created: `prj_MdblwQgaeBoYZnRSa1qZFzYLdJW7`, root `merchant/`.
- Project `agentpay-guard` created: `prj_gXTUkAkfT1eHexVMG7TX50WWHRA8`, root `.`.
- Local proof before deploy: `npm test` 11/11, `npm run check` 28/28.

## Blocked
1. GitHub connector `create_repository` for public `Omooii/AgentPay-Guard`
   failed: `403 Resource not accessible by integration`. Search confirms
   the repo does not exist. A browser session signed in as Omooii (or Tatang
   on his phone) must create the empty public repo first; then push this
   folder with the GitHub connector `push-files` snapshot (exclude
   `evidence/buyer-mobile.png`, binary; sync metadata excluded).
2. Official conformance checker (`cognizant-ai-labs/agentic-web`,
   `conformance/check_site.mjs`, HEAD `392f135dcdb3989f50a07cad548078038c85be2c`)
   was cloned to `/tmp/agentic-web`, but the clone result failed the
   execution-risk check. Do not run it until Tatang explicitly approves
   running that official checker code. Chrome/Chromium also not found on PATH.
3. Vercel SSO protection could not be disabled via connector
   (`403 You don't have permission to update the vercel authentication`).
   Production custom domains are excepted (`all_except_custom_domains`);
   verify public no-login access after first production deploy. Note:
   `agentpay-guard.vercel.app` already answered 200 before our deploy, so
   Vercel will likely assign a suffixed production domain — use the actual
   assigned domain, never assume.

## Next steps in order
1. Create empty public repo `Omooii/AgentPay-Guard` in browser.
2. Push snapshot of this folder to `main` (paths manifest prepared at
   `~/workspace/hackathons/cognizant/agentpay-guard-paths.txt`, NUL-delimited
   copy alongside; regenerate if files changed).
3. Link both Vercel projects to the repo (`create_git_project` with
   rootDirectory `merchant` for merchant, `.`/omitted for buyer), deploy
   production, record actual domains.
4. Lock peers: buyer `allowed_peers=[merchant origin]`,
   `peer_policy.mode=closed`; merchant `allowed_peers=[buyer origin]`,
   `peer_policy.mode=closed`; set buyer `DEFAULT_MERCHANT_URL` in
   `script.js` to merchant origin; add merchant network reference/imports
   if spec requires. Push, redeploy production.
5. Verify public: buyer/merchant `/`, `agent-manifest.json`, network JSON,
   `invoice.json?variant=normal` CORS, cross-site ALLOW/BLOCK.
6. With Tatang approval to run official checker code:
   `node conformance/check_site.mjs https://<buyer-domain>/` (and merchant),
   fix until `Result: PASS`, record output here.
