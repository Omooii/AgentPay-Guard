# Judge criteria map — MagneticPay (22 Dec 2026)

Stage 1 conformance (pass/fail) + Stage 2 equal weight: Technological
Implementation, Design, Potential Impact, Quality of Idea.

| Criterion | Evidence in build | Gap |
|---|---|---|
| Technological | Two agentic sites (manifest/network/actions/bridge/BYOK), 4 merchants with own catalog+invoice.json, deterministic guard (allowlist, caps, expiry, freshness, amount-vs-items, replay, vault-spendable), trust panel (10 checks), SHA-256 receipt + WebCrypto ECDSA device signature, 15 tests, self-check PASS | Official checker must re-PASS after MagneticPay deploy; BYOK live-key flow unproven |
| Design | Phone-style wallet: 4 tabs (Wallet/Merchants/Vault/Security & AI), bottom nav, balance + Receive/Send, Live Security Feed, merchant cards, two-panel ALLOW/BLOCK, raw JSON toggle, English UI | Video + Devpost gallery pending |
| Potential Impact | Allowance Vault + Trust Bond as reusable agent-spending pattern; `template/` + open-source `guard-core.js`; no central server; key never reaches merchant | No external users yet; settlement simulated, labelled |
| Quality of Idea | Open Agentic Wallet, not a DeFi clone: vault/bond framed as agent risk limits, AI Coach explains before approval, 4 merchant risk types demonstrable live | Show cross-site call in video, not only buttons |
| Conformance | Previous build PASS both live sites 22 Dec; network IDs unchanged by rebrand; irreversible approve with confirmation, never shared cross-site | Re-run official checker on live URLs after deploy — gate before submit |

Readiness: MagneticPay rebrand + Policy Wallet upgrade complete locally
(15/15 tests). Remaining: Tatang push approval → deploy → official
conformance re-run → Tatang voice video <2 min → Devpost submit by
11 Jan 2027 23:00 WIB (target 10 Jan).
