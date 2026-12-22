# Judge criteria map — AgentPay Guard (22 Dec 2026)

Stage 1 conformance (pass/fail) + Stage 2 equal weight: Technological
Implementation, Design, Potential Impact, Quality of Idea.

| Criterion | Evidence in build | Gap |
|---|---|---|
| Technological | Two agentic sites (manifest/network/actions/bridge/BYOK), deterministic guard (allowlist, caps, expiry, freshness, amount-vs-items, replay), AgentScope trust panel (10 checks), SHA-256 receipt binding invoice+policy, 11 tests, conformance self-check 28 PASS | Official `check_site.mjs` not yet run on public URL; BYOK LLM flow not proven with a real key |
| Design | Hero problem statement, 4-step flow, scenario chips, per-check ALLOW/BLOCK list, policy editor, receipt export/verify, mobile + focus + reduced-motion | No public deploy screenshot set / Devpost gallery yet |
| Potential Impact | Real audience (small wholesale shops + buyers), reusable `template/` (policy example, invoice schema, copy-paste guard-core), no central server, key never reaches merchant | No external users yet; settlement simulated and labelled |
| Quality of Idea | "No receipt, no payment": buyer-side guard + verifiable receipt across origins, attack variants demonstrable live, not another site checker | Must show cross-site agent call in video, not only buttons |
| Conformance | Self-check `npm run check` 28/28; manifests aligned, BYOK router declared, CORS headers, sample queries, irreversible approve with confirmation, approval never shared cross-site | Public deploy + official checker PASS is the 7 Jan gate |

Readiness: **±50%** (was ±35%). Remaining: public deploy (needs Tatang
approval for GitHub repo + two free Vercel projects), official conformance
PASS, BYOK end-to-end, provenance of runtime, video with Tatang's own voice
<2 min, Devpost draft. Submit target 10 Jan 2027.
