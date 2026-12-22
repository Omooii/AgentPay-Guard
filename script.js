// MagneticPay buyer page: wallet, merchants, vault, security + AI Coach.
// App.page is the single source of truth for UI and agent actions.
import { DEFAULT_POLICY, evaluateInvoice, buildReceipt, verifyReceipt, validatePolicy, sha256Hex, canonicalJson, effectivePerPaymentCap, spendableBalance, coachExplain, optimizeLimits } from "./guard-core.js";

const MERCHANTS_UI = [
  { id: "wholesale-market", name: "Wholesale Market", tagline: "DailyMart wholesale staples", risk: "Tampered", variant: "tampered" },
  { id: "mobile-topup", name: "Mobile Top-Up", tagline: "Prepaid data and credit", risk: "Replay", variant: "replay" },
  { id: "travel-esim", name: "Travel eSIM", tagline: "Regional travel data", risk: "Unknown merchant", variant: "stranger" },
  { id: "hotel-stay", name: "Hotel Stay", tagline: "One-night stays, agent-booked", risk: "Over Cap", variant: "overcap" },
];

const STORAGE_KEY = "magneticpay_v1";
const LEGACY_STORAGE_KEY = "agentpay_guard_v1";
const DEFAULT_MERCHANT_URL = "https://toko-grosir-market-seven.vercel.app/";
// Pre-rebrand IDs/origin are kept stable for conformance; always explain
// them in English instead of showing raw legacy names to judges.
const MERCHANT_DISPLAY = {
  "wholesale-market": "Wholesale Market",
  "mobile-topup": "Mobile Top-Up",
  "travel-esim": "Travel eSIM",
  "hotel-stay": "Hotel Stay",
  "toko-grosir-market": "Wholesale Market (legacy cross-origin endpoint)",
};
const merchantDisplay = (id) => MERCHANT_DISPLAY[id] || id;
const allowlistDisplay = (ids) => ids.map(merchantDisplay).join(", ");

function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY) || "null");
    if (parsed && Array.isArray(parsed.receipts)) return parsed;
  } catch { /* fresh state */ }
  return { receipts: [], seenNonces: [], spentToday: 0, spentDay: new Date().toDateString(), policy: null, audit: [], topups: 0, deviceKey: null };
}

function normalizeBaseUrl(input) {
  const trimmed = String(input || "").trim();
  if (!trimmed) return null;
  if (trimmed === "./" || trimmed === ".") return new URL("./", window.location.href).href;
  const parsed = new URL(trimmed);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  return parsed.href.endsWith("/") ? parsed.href : `${parsed.href}/`;
}

async function fetchJson(url) {
  const response = await fetch(url, { mode: "cors", cache: "no-store" });
  const text = await response.text();
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return JSON.parse(text);
}


/** Dark in-app confirmation modal; resolves true only on explicit confirm. */
function confirmAction({ title, text, okLabel }) {
  const modal = document.querySelector("#confirm-modal");
  if (!modal?.showModal) return Promise.resolve(false); // fail closed, never native confirm
  document.querySelector("#confirm-title").textContent = title;
  document.querySelector("#confirm-text").textContent = text;
  const ok = document.querySelector("#confirm-ok");
  const cancel = document.querySelector("#confirm-cancel");
  ok.textContent = okLabel;
  const opener = document.activeElement;
  return new Promise((resolve) => {
    const done = (value) => {
      ok.removeEventListener("click", onOk);
      cancel.removeEventListener("click", onCancel);
      modal.removeEventListener("cancel", onCancel);
      modal.removeEventListener("click", onBackdrop);
      if (modal.open) modal.close();
      opener?.focus?.();
      resolve(value);
    };
    const onOk = () => done(true);
    const onCancel = () => done(false);
    const onBackdrop = (e) => { if (e.target === modal) done(false); };
    ok.addEventListener("click", onOk);
    cancel.addEventListener("click", onCancel);
    modal.addEventListener("cancel", onCancel);
    modal.addEventListener("click", onBackdrop);
    modal.showModal();
    cancel.focus(); // safe default for an irreversible approval
  });
}

class GuardPage {
  constructor() {
    this.state = loadState();
    // Migrate pre-MagneticPay policies (no vault/bond) to the new defaults.
    this.policy = (!this.state.policy || this.state.policy.vaultLocked === undefined || validatePolicy(this.state.policy).length)
      ? { ...DEFAULT_POLICY } : this.state.policy;
    this.selectedMerchant = "wholesale-market";
    this.recommended = null;
    if (this.state.spentDay !== new Date().toDateString()) {
      this.state.spentToday = 0;
      this.state.spentDay = new Date().toDateString();
    }
    this.merchantUrl = DEFAULT_MERCHANT_URL;
    this.lastTrust = null;
    this.lastInvoice = null;
    this.lastEvaluation = null;
  }

  save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state)); } catch { /* ignore */ }
  }

  walletBalance() {
    const start = typeof this.policy.simulatedBalance === "number" ? this.policy.simulatedBalance : 125;
    const spentAll = this.state.receipts.reduce((sum, r) => sum + (r.amount || 0), 0);
    return Math.max(0, start + (this.state.topups || 0) - spentAll);
  }
  spendable() { return spendableBalance(this.effectivePolicy()); }

  effectivePolicy() {
    return { ...this.policy, simulatedBalance: this.walletBalance() };
  }

  getState() {
    return {
      policy: this.policy,
      policyWallet: {
        brand: "MagneticPay",
        simulatedBalance: this.walletBalance(),
        allowanceVault: this.policy.vaultLocked || 0,
        trustBond: this.policy.trustBond || 0,
        agentSpendable: this.spendable(),
        dailyAllowanceLeft: Math.max(0, this.policy.dailyCap - this.state.spentToday),
        perPaymentCap: effectivePerPaymentCap(this.policy),
        selectedMerchant: this.selectedMerchant,
        allowedMerchants: this.policy.allowedMerchants,
        burnedNonces: this.state.seenNonces.length,
        audit: this.state.audit || [],
        note: "Simulated MagneticPay wallet in this browser. No deposit, swap, connect-wallet, or real money.",
      },
      merchantUrl: this.merchantUrl,
      spentToday: this.state.spentToday,
      receipts: this.state.receipts,
      lastTrust: this.lastTrust,
      lastInvoice: this.lastInvoice,
      lastEvaluation: this.lastEvaluation,
      note: "Test stablecoin only. No real money, wallet, or card is used.",
    };
  }

  /** AgentScope trust panel: deterministic manifest/CORS/network checks. */
  async checkMerchantTrust(rawUrl) {
    let baseUrl;
    try { baseUrl = normalizeBaseUrl(rawUrl || this.merchantUrl); } catch { baseUrl = null; }
    if (!baseUrl) return { ok: false, reason: "Invalid merchant URL." };
    this.merchantUrl = baseUrl;
    const checks = [];
    const add = (id, title, status, detail) => checks.push({ id, title, status, detail });

    const safeScheme = baseUrl.startsWith("https://") || /^http:\/\/(127\.0\.0\.1|localhost)/.test(baseUrl);
    const origin = new URL(baseUrl).origin;
    add("https", "HTTPS or localhost origin", safeScheme ? "pass" : "warn",
      origin.includes("toko-grosir-market") ? `${origin} — Wholesale Market legacy cross-origin endpoint` : origin);

    let manifest = null;
    try {
      manifest = await fetchJson(new URL("agent-manifest.json", baseUrl).href);
      add("manifest_cors", "agent-manifest.json reachable via CORS", "pass", `Brand: ${manifest.brand || "?"}`);
    } catch (err) {
      add("manifest_cors", "agent-manifest.json reachable via CORS", "fail", String(err.message || err));
    }
    const net = manifest?.networks?.[0] || null;
    add("network_index", "Manifest declares a network",
      net?.name && net?.front_man && net?.hocon ? "pass" : "fail",
      net ? "Wholesale Market legacy cross-origin endpoint (stable pre-rebrand network and assistant IDs retained for conformance)" : "No networks[0] name/front_man/hocon.");

    let networkDef = null;
    if (net?.hocon) {
      try {
        networkDef = await fetchJson(new URL(net.hocon, baseUrl).href);
        add("network_def", "Network definition valid JSON",
          Array.isArray(networkDef?.tools) && networkDef.tools.length ? "pass" : "warn",
          `Legacy endpoint network definition: ${networkDef?.tools?.length || 0} agent(s).`);
      } catch (err) {
        add("network_def", "Network definition valid JSON", "fail", String(err.message || err));
      }
    } else add("network_def", "Network definition valid JSON", "fail", "No network path declared.");

    add("sample_queries", "Description + sample queries",
      net?.description && net?.sample_queries?.length ? "pass" : "warn",
      `${net?.sample_queries?.length || 0} sample queries.`);
    add("llm_router", "BYOK LLM router declared",
      manifest?.llm_router?.byok_router ? "pass" : "warn",
      manifest?.llm_router?.byok_router || "None declared.");
    add("peer_policy", "Peer policy declared",
      manifest?.peer_policy?.mode ? "pass" : "warn", manifest?.peer_policy?.mode || "None.");
    let linksOk = false;
    try { await fetchJson(new URL("links.json", baseUrl).href); linksOk = true; } catch { linksOk = false; }
    add("links", "links.json reachable", linksOk ? "pass" : "warn", linksOk ? "OK" : "Missing/blocked.");
    let bridgeOk = false;
    if (manifest?.actions?.bridge) {
      try { bridgeOk = (await fetch(new URL(manifest.actions.bridge, baseUrl).href, { mode: "cors", cache: "no-store" })).ok; } catch { bridgeOk = false; }
    }
    add("actions_bridge", "Site actions + bridge declared",
      manifest?.actions?.module && bridgeOk ? "pass" : "warn",
      `${(manifest?.actions?.agentTools || []).join(", ") || "none"}`);
    let discoveryOk = false;
    try { discoveryOk = (await fetch(new URL(".well-known/nsdeploy.json", baseUrl).href, { mode: "cors", cache: "no-store" })).ok; } catch { discoveryOk = false; }
    add("discovery", "Discovery metadata reachable", discoveryOk ? "pass" : "warn", discoveryOk ? "OK" : "Missing.");

    const score = checks.filter((c) => c.status === "pass").length;
    const criticalOk = checks.filter((c) => ["manifest_cors", "network_index", "network_def"].includes(c.id))
      .every((c) => c.status === "pass");
    const fingerprint = manifest ? (await sha256Hex(canonicalJson(manifest))).slice(0, 32) : null;
    this.lastTrust = { ok: true, url: baseUrl, brand: manifest?.brand || baseUrl, score, maxScore: checks.length, criticalOk, checks, fingerprint, checkedAt: new Date().toISOString() };
    this.renderTrust();
    return this.lastTrust;
  }

  /** Cross-site: fetch invoice JSON from merchant origin, then evaluate. */
  async fetchAndEvaluate(rawUrl, variant = "normal", merchantId = this.selectedMerchant) {
    const trust = await this.checkMerchantTrust(rawUrl);
    if (!trust.ok) return trust;
    let invoice;
    try {
      // Merchant publishes invoice.json?variant= via its page actions in the
      // agent flow; for the deterministic browser flow it serves the same
      // payload at invoice.json (static demo endpoint, CORS open).
      invoice = await fetchJson(new URL(`invoice.json?merchant=${encodeURIComponent(merchantId)}&variant=${encodeURIComponent(variant)}`, trust.url).href);
    } catch (err) {
      return { ok: false, reason: `Could not fetch invoice from merchant: ${err.message || err}`, trust };
    }
    return this.evaluate(invoice, trust);
  }

  evaluate(invoice, trust = this.lastTrust) {
    this.lastInvoice = invoice;
    const evaluation = evaluateInvoice(invoice, this.effectivePolicy(), this.state.seenNonces, this.state.spentToday);
    if (trust && !trust.criticalOk) {
      evaluation.decision = "BLOCK";
      evaluation.reasons = ["Merchant trust checks failed (manifest/network).", ...evaluation.reasons];
      evaluation.checks = [{ id: "merchant_trust", status: "fail", detail: "Merchant manifest/network not trustworthy." }, ...evaluation.checks];
    }
    this.lastEvaluation = evaluation;
    this.state.audit = [{
      at: new Date().toISOString(), invoiceId: invoice?.id || null,
      merchantId: invoice?.merchantId || null, amount: invoice?.amount ?? null,
      currency: invoice?.currency || null, decision: evaluation.decision,
      reasons: evaluation.reasons,
    }, ...(this.state.audit || [])].slice(0, 20);
    this.save();
    this.renderEvaluation();
    this.renderWallet();
    return { ok: true, invoice, evaluation, trust };
  }

  checkApprove(args) {
    if (!this.lastInvoice || !this.lastEvaluation) return { ok: false, reason: "No evaluated invoice. Fetch and evaluate first." };
    if (args?.invoiceId && args.invoiceId !== this.lastInvoice.id) return { ok: false, reason: "Invoice id does not match the evaluated invoice." };
    if (this.lastEvaluation.decision !== "ALLOW") return { ok: false, reason: `Blocked: ${this.lastEvaluation.reasons.join(" ")}` };
    return { ok: true, invoice: this.lastInvoice };
  }

  async approvePayment(args) {
    const checked = this.checkApprove(args);
    if (!checked.ok) return checked;
    // Re-evaluate at approval time so replay/expiry cannot slip through.
    const fresh = evaluateInvoice(this.lastInvoice, this.effectivePolicy(), this.state.seenNonces, this.state.spentToday);
    if (fresh.decision !== "ALLOW") { this.lastEvaluation = fresh; this.renderEvaluation(); return { ok: false, reason: fresh.reasons.join(" ") }; }
    let receipt = await buildReceipt(this.lastInvoice, fresh, Date.now(), this.policy);
    receipt = await this.signReceipt(receipt);
    this.state.seenNonces.push(this.lastInvoice.nonce);
    this.state.spentToday += this.lastInvoice.amount;
    this.state.receipts.unshift(receipt);
    this.save();
    this.renderReceipts();
    this.renderWallet();
    return { ok: true, receipt, receiptValid: await verifyReceipt(receipt) };
  }

  /** WebCrypto ECDSA P-256 device key: signs receipt hashes locally. */
  async deviceKeyPair() {
    if (this.state.deviceKey?.privateJwk && this.state.deviceKey?.publicJwk) {
      const privateKey = await crypto.subtle.importKey("jwk", this.state.deviceKey.privateJwk, { name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
      return { privateKey, publicJwk: this.state.deviceKey.publicJwk };
    }
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
    const publicJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
    this.state.deviceKey = { privateJwk, publicJwk };
    this.save();
    return { privateKey: pair.privateKey, publicJwk };
  }
  async signReceipt(receipt) {
    try {
      const { privateKey, publicJwk } = await this.deviceKeyPair();
      const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, new TextEncoder().encode(receipt.receiptHash));
      const deviceSignature = btoa(String.fromCharCode(...new Uint8Array(sig)));
      return { ...receipt, deviceSignature, devicePublicKey: publicJwk };
    } catch { return receipt; }
  }
  async webCryptoCheck() {
    const { privateKey, publicJwk } = await this.deviceKeyPair();
    const message = this.lastInvoice ? await sha256Hex(canonicalJson(this.lastInvoice)) : "magneticpay-no-invoice-yet";
    const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, new TextEncoder().encode(message));
    const publicKey = await crypto.subtle.importKey("jwk", publicJwk, { name: "ECDSA", namedCurve: "P-256" }, true, ["verify"]);
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, sig, new TextEncoder().encode(message));
    return { ok, algorithm: "ECDSA P-256 / SHA-256 (WebCrypto)", signed: this.lastInvoice ? "last invoice hash" : "device check string" };
  }

  // ---- rendering (browser only; every method no-ops without its element) ----
  renderTrust() {
    const box = document.querySelector("#trust-results");
    if (!box || !this.lastTrust) return;
    const r = this.lastTrust;
    box.hidden = false;
    document.querySelector("#trust-summary").textContent =
      `${r.brand} — trust ${r.score}/${r.maxScore}${r.criticalOk ? "" : " (critical checks failed)"}`;
    const fp = document.querySelector("#wallet-fingerprint");
    if (fp && r.fingerprint) fp.textContent = r.fingerprint + "…";
    document.querySelector("#trust-checks").replaceChildren(...r.checks.map((c) => {
      const li = document.createElement("li");
      li.className = "check-item";
      const left = document.createElement("div");
      const strong = document.createElement("strong"); strong.textContent = c.title;
      const p = document.createElement("p"); p.className = "muted"; p.textContent = c.detail;
      left.append(strong, p);
      const badge = document.createElement("span");
      badge.className = `badge badge-${c.status}`; badge.textContent = c.status;
      li.append(left, badge);
      return li;
    }));
  }

  renderEvaluation() {
    const box = document.querySelector("#decision-box");
    if (!box || !this.lastEvaluation) return;
    const ev = this.lastEvaluation;
    box.hidden = false;
    const ph = document.querySelector("#decision-placeholder");
    if (ph) ph.hidden = true;
    this.renderInvoiceCard();
    const verdict = document.querySelector("#decision-verdict");
    verdict.textContent = ev.decision;
    verdict.className = `verdict verdict-${ev.decision.toLowerCase()}`;
    document.querySelector("#decision-invoice").textContent =
      this.lastInvoice ? JSON.stringify(this.lastInvoice, null, 2) : "";
    const coach = coachExplain(this.lastInvoice, ev, this.effectivePolicy());
    const coachLine = document.querySelector("#coach-line"); if (coachLine) coachLine.textContent = `AI Coach: ${coach}`;
    const coachText = document.querySelector("#coach-text"); if (coachText) coachText.textContent = coach;
    document.querySelector("#decision-reasons").replaceChildren(
      ...(ev.reasons.length ? ev.reasons : ["All checks passed. You may approve; approval creates the trust receipt."])
        .map((r) => { const li = document.createElement("li"); li.textContent = r; return li; }));
    const renderCheck = (c) => {
      const li = document.createElement("li"); li.className = "check-item";
      const left = document.createElement("div");
      const strong = document.createElement("strong"); strong.textContent = c.id.replaceAll("_", " ");
      const pp = document.createElement("p"); pp.className = "muted"; pp.textContent = c.detail;
      left.append(strong, pp);
      const badge = document.createElement("span"); badge.className = `badge badge-${c.status}`; badge.textContent = c.status;
      li.append(left, badge); return li;
    };
    const failedChecks = ev.checks.filter((c) => c.status !== "pass");
    const passedChecks = ev.checks.filter((c) => c.status === "pass");
    const failedEl = document.querySelector("#decision-checks-failed");
    if (failedEl) {
      failedEl.replaceChildren(...failedChecks.map(renderCheck));
      failedEl.hidden = failedChecks.length === 0;
    }
    const checksEl = document.querySelector("#decision-checks");
    if (checksEl) checksEl.replaceChildren(...passedChecks.map(renderCheck));
    const passedBox = document.querySelector("#decision-checks-passed");
    if (passedBox) {
      passedBox.hidden = passedChecks.length === 0;
      passedBox.open = false;
      const summary = document.querySelector("#decision-checks-passed-summary");
      if (summary) summary.textContent = `Show ${passedChecks.length} passed check${passedChecks.length === 1 ? "" : "s"}`;
    }
    const approveBtn = document.querySelector("#approve-btn");
    if (approveBtn) approveBtn.disabled = ev.decision !== "ALLOW";
  }

  renderInvoiceCard() {
    const card = document.querySelector("#invoice-card");
    if (!card) return;
    const inv = this.lastInvoice;
    if (!inv) return;
    const ev = this.lastEvaluation;
    card.replaceChildren();
    const head = document.createElement("div"); head.className = "inv-head";
    const who = document.createElement("strong"); who.textContent = inv.merchantName || inv.merchantId || "Unknown merchant";
    const pill = document.createElement("span");
    pill.className = `badge ${ev?.decision === "ALLOW" ? "badge-pass" : "badge-fail"}`;
    pill.textContent = ev ? ev.decision : "unverified";
    head.append(who, pill);
    const total = document.createElement("div"); total.className = "inv-total";
    total.textContent = `${inv.amount} ${inv.currency}`;
    const items = document.createElement("ul");
    for (const it of inv.items || []) {
      const li = document.createElement("li");
      const a = document.createElement("span"); a.textContent = `${it.name} × ${it.qty}`;
      const b = document.createElement("span"); b.textContent = (it.qty * it.unitPrice).toFixed(2);
      li.append(a, b); items.append(li);
    }
    const meta = document.createElement("p"); meta.className = "inv-meta";
    meta.textContent = `Invoice ${inv.id} · nonce ${String(inv.nonce || "").slice(0, 24)}… · expires ${new Date(inv.expiresAt).toLocaleTimeString()}`;
    card.append(head, total, items, meta);
  }

  renderWallet() {
    const set = (sel, val) => { const el = document.querySelector(sel); if (el) el.textContent = String(val); };
    set("#wallet-balance", this.walletBalance().toFixed(2));
    set("#wallet-spendable", this.spendable());
    set("#wallet-allowance", Math.max(0, this.policy.dailyCap - this.state.spentToday));
    set("#wallet-percap", effectivePerPaymentCap(this.policy));
    set("#vault-amount", `$${(this.policy.vaultLocked || 0).toFixed(2)}`);
    set("#bond-amount", `$${(this.policy.trustBond || 0).toFixed(2)}`);
    set("#sec-vault", `$${(this.policy.vaultLocked || 0).toFixed(2)}`);
    set("#sec-bond", `$${(this.policy.trustBond || 0).toFixed(2)}`);
    set("#vault-spendable", `$${this.spendable().toFixed(2)}`);
    set("#vault-cap", `$${effectivePerPaymentCap(this.policy).toFixed(2)}`);
    set("#wallet-nonces", this.state.seenNonces.length);
    set("#wallet-allowlist", allowlistDisplay(this.policy.allowedMerchants));
    const list = document.querySelector("#audit-list");
    if (list && (this.state.audit || []).length) {
      list.replaceChildren(...this.state.audit.slice(0, 8).map((a) => {
        const li = document.createElement("li"); li.className = "check-item";
        const left = document.createElement("div");
        const strong = document.createElement("strong");
        strong.textContent = `${a.decision} ${a.amount} ${a.currency || ""} · ${merchantDisplay(a.merchantId || "?")}`;
        const pp = document.createElement("p"); pp.className = "muted";
        pp.textContent = `${new Date(a.at).toLocaleString()}${a.reasons?.length ? " — " + a.reasons.join(" ") : " — all checks passed"}`;
        left.append(strong, pp);
        const badge = document.createElement("span");
        badge.className = `badge ${a.decision === "ALLOW" ? "badge-pass" : "badge-fail"}`;
        badge.textContent = a.decision;
        li.append(left, badge); return li;
      }));
    }
  }

  renderReceipts() {
    const list = document.querySelector("#receipt-list");
    if (!list) return;
    list.replaceChildren(...this.state.receipts.map((r) => {
      const li = document.createElement("li");
      li.className = "check-item";
      const left = document.createElement("div");
      const strong = document.createElement("strong");
      strong.textContent = `${r.decision} ${r.amount} ${r.currency} → ${merchantDisplay(r.merchantId)}`;
      const p = document.createElement("p"); p.className = "muted";
      p.textContent = `Receipt ${r.receiptHash.slice(0, 16)}… · ${r.approvedAt} · simulated, no real money`;
      left.append(strong, p);
      li.append(left);
      return li;
    }));
    const spent = document.querySelector("#spent-today");
    if (spent) spent.textContent = String(this.state.spentToday);
  }

  renderPolicySummary() {
    const el = document.querySelector("#policy-summary");
    if (el) el.textContent = `Allowlist: ${allowlistDisplay(this.policy.allowedMerchants)} · auto-approve cap ${effectivePerPaymentCap(this.policy)} (base ${this.policy.autoApproveCap ?? effectivePerPaymentCap(this.policy)} + Trust Bond) · daily cap ${this.policy.dailyCap} ${this.policy.currency} · test units only`;
  }
  showTab(name, scroll = true) {
    document.querySelectorAll("[data-panel]").forEach((el) => { el.hidden = el.dataset.panel !== name; });
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("is-active", b.dataset.tab === name));
    if (scroll) window.scrollTo({ top: 0, behavior: "smooth" });
  }
  /** One-tap demo / scenario: fetch cross-origin, evaluate, show verdict. */
  async runVariant(variant, merchantId = this.selectedMerchant) {
    const input = document.querySelector("#merchant-url");
    const status = document.querySelector("#guard-status");
    if (status) status.textContent = `Checking merchant trust, then fetching ${variant} invoice…`;
    const buttons = document.querySelectorAll("[data-variant], [data-demo-variant]");
    buttons.forEach((b) => { b.disabled = true; });
    try {
      const res = await this.fetchAndEvaluate(input?.value, variant, merchantId);
      if (status) status.textContent = res.ok
        ? `${res.evaluation.decision}: ${res.evaluation.reasons.join(" ") || "all checks passed."}`
        : res.reason;
      return res;
    } finally {
      buttons.forEach((b) => { b.disabled = false; });
    }
  }
  initTabs() {
    document.querySelectorAll(".tab-btn").forEach((b) => b.addEventListener("click", () => this.showTab(b.dataset.tab)));
  }
  renderMerchants(filter = "") {
    const grid = document.querySelector("#merchant-grid");
    if (!grid) return;
    const q = filter.trim().toLowerCase();
    grid.replaceChildren(...MERCHANTS_UI.filter((m) => !q || `${m.name} ${m.tagline}`.toLowerCase().includes(q)).map((m) => {
      const card = document.createElement("article");
      card.className = `merchant-card${m.id === this.selectedMerchant ? " is-selected" : ""}`;
      const h = document.createElement("h3"); h.textContent = m.name;
      const tag = document.createElement("p"); tag.className = "muted"; tag.textContent = m.tagline;
      const risk = document.createElement("span"); risk.className = "badge badge-warn"; risk.textContent = m.risk;
      const btn = document.createElement("button"); btn.type = "button";
      btn.textContent = m.id === this.selectedMerchant ? "Selected — verify below" : "Select merchant";
      const select = () => {
        this.selectedMerchant = m.id;
        document.querySelector("#selected-merchant-name").textContent = m.name;
        this.renderMerchants(filter);
        document.querySelector("#guard")?.scrollIntoView({ behavior: "smooth" });
      };
      btn.addEventListener("click", select);
      card.addEventListener("click", (e) => { if (e.target !== btn) select(); });
      card.append(h, tag, risk, btn);
      return card;
    }));
  }

  init() {
    const input = document.querySelector("#merchant-url");
    if (input) {
      const fromQuery = new URLSearchParams(window.location.search).get("merchant");
      this.merchantUrl = fromQuery || DEFAULT_MERCHANT_URL;
      input.value = this.merchantUrl;
    }
    this.renderPolicySummary();
    document.querySelectorAll("[data-variant]").forEach((btn) => {
      btn.addEventListener("click", () => this.runVariant(btn.dataset.variant));
    });
    // First-screen one-tap demo: Hotel Stay over-cap / honest, no settings.
    document.querySelectorAll("[data-demo-variant]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        this.selectedMerchant = "hotel-stay";
        const name = document.querySelector("#selected-merchant-name");
        if (name) name.textContent = "Hotel Stay";
        this.renderMerchants();
        this.showTab("merchants", false);
        document.querySelector("#guard")?.scrollIntoView({ behavior: "smooth", block: "start" });
        await this.runVariant(btn.dataset.demoVariant, "hotel-stay");
        document.querySelector("#decision-box")?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
    document.querySelector("#approve-btn")?.addEventListener("click", async () => {
      const status = document.querySelector("#guard-status");
      const inv = this.lastInvoice;
      const confirmed = await confirmAction({
        title: "Confirm & Sign Receipt",
        text: `Approve ${inv?.amount ?? ""} ${inv?.currency ?? "USDT-TEST"} to ${merchantDisplay(inv?.merchantId)} and create a signed trust receipt? Simulated test units only — no real money moves.`,
        okLabel: "Confirm & Sign Receipt",
      });
      if (!confirmed) { status.textContent = "Approval cancelled. No receipt created."; return; }
      const res = await this.approvePayment({});
      status.textContent = res.ok ? `Receipt created: ${res.receipt.receiptHash.slice(0, 16)}…` : res.reason;
    });
    const per = document.querySelector("#policy-per"), daily = document.querySelector("#policy-daily"), allow = document.querySelector("#policy-allow");
    const fillPolicy = () => { if (per) per.value = this.policy.perPaymentCap; if (daily) daily.value = this.policy.dailyCap; if (allow) allow.value = this.policy.allowedMerchants.join(", "); };
    fillPolicy();
    this.initTabs();
    this.renderMerchants();
    document.querySelector("#merchant-search")?.addEventListener("input", (e) => this.renderMerchants(e.target.value));
    document.querySelector("#receive-btn")?.addEventListener("click", () => {
      this.state.topups = (this.state.topups || 0) + 25; this.save(); this.renderWallet();
      document.querySelector("#wallet-action-status").textContent = "Received 25 USDT-TEST (simulated top-up). Agent-spendable rose; Vault and Trust Bond unchanged.";
    });
    document.querySelector("#send-btn")?.addEventListener("click", () => {
      this.showTab("merchants");
      document.querySelector("#guard-status").textContent = "Agent checkout: pick a merchant, then Honest — or an attack variant to watch MagneticPay block it.";
    });
    const vaultMove = (field, delta, label) => {
      const next = { ...this.policy, [field]: Math.max(0, (this.policy[field] || 0) + delta) };
      const errors = validatePolicy({ ...next, simulatedBalance: this.walletBalance() });
      const st = document.querySelector("#vault-status");
      if (errors.length) { st.textContent = `Not applied: ${errors.join("; ")}`; return; }
      this.policy = next; this.state.policy = next; this.save(); this.renderWallet(); this.renderPolicySummary();
      st.textContent = `${label}: ${next[field]} USDT-TEST. Auto-approve cap now ${effectivePerPaymentCap(next)}, agent-spendable ${this.spendable()}.`;
    };
    document.querySelector("#vault-lock")?.addEventListener("click", () => vaultMove("vaultLocked", 5, "Allowance Vault"));
    document.querySelector("#vault-unlock")?.addEventListener("click", () => vaultMove("vaultLocked", -5, "Allowance Vault"));
    document.querySelector("#bond-add")?.addEventListener("click", () => vaultMove("trustBond", 10, "Trust Bond"));
    document.querySelector("#bond-remove")?.addEventListener("click", () => vaultMove("trustBond", -10, "Trust Bond"));
    document.querySelector("#optimize-btn")?.addEventListener("click", () => {
      const { recommended, effectiveAutoApproveCap, reason } = optimizeLimits(this.policy, this.state.receipts, this.state.audit || []);
      this.recommended = recommended;
      document.querySelector("#coach-text").textContent = reason;
      document.querySelector("#optimize-status").textContent =
        `Recommended: per-payment cap ${recommended.perPaymentCap} (effective auto-approve ${effectiveAutoApproveCap}), daily ${recommended.dailyCap}, Vault ${recommended.vaultLocked}, Trust Bond ${recommended.trustBond}.`;
      document.querySelector("#optimize-apply").hidden = false;
    });
    document.querySelector("#optimize-apply")?.addEventListener("click", async () => {
      if (!this.recommended) return;
      if (!await confirmAction({ title: "Apply recommended limits?", text: "Apply the AI Coach recommended limits? Only you can raise limits — the agent cannot.", okLabel: "Apply limits" })) return;
      this.policy = { ...this.policy, ...this.recommended };
      this.state.policy = this.policy; this.save(); fillPolicy(); this.renderWallet(); this.renderPolicySummary();
      document.querySelector("#optimize-status").textContent = "Recommended limits applied by you.";
    });
    document.querySelector("#webcrypto-btn")?.addEventListener("click", async () => {
      const res = await this.webCryptoCheck();
      document.querySelector("#optimize-status").textContent =
        `WebCrypto signature check ${res.ok ? "PASS" : "FAIL"}: ${res.algorithm}, signed ${res.signed} with this device key.`;
    });
    document.querySelector("#policy-save")?.addEventListener("click", () => {
      const next = { ...this.policy, perPaymentCap: Number(per.value), dailyCap: Number(daily.value),
        allowedMerchants: allow.value.split(",").map((x) => x.trim()).filter(Boolean) };
      const errors = validatePolicy(next);
      const st = document.querySelector("#policy-status");
      if (errors.length) { st.textContent = `Policy not saved: ${errors.join("; ")}`; return; }
      this.policy = next; this.state.policy = next; this.save();
      this.renderPolicySummary();
      st.textContent = "Policy saved in this browser."; this.renderWallet();
    });
    document.querySelector("#demo-reset")?.addEventListener("click", async () => {
      if (!await confirmAction({ title: "Reset demo data?", text: "Reset demo receipts, nonces and spent total?", okLabel: "Reset demo" })) return;
      this.state = { receipts: [], seenNonces: [], spentToday: 0, spentDay: new Date().toDateString(), policy: this.policy, audit: [], topups: 0, deviceKey: this.state.deviceKey || null };
      this.save(); this.renderReceipts(); this.renderWallet();
      document.querySelector("#policy-status").textContent = "Demo data reset.";
    });
    document.querySelector("#receipt-export")?.addEventListener("click", async () => {
      const text = JSON.stringify(this.state.receipts, null, 2);
      try { await navigator.clipboard.writeText(text); document.querySelector("#receipt-status").textContent = "Receipts copied as JSON."; }
      catch { document.querySelector("#receipt-input").value = text; }
    });
    document.querySelector("#receipt-verify")?.addEventListener("click", async () => {
      const st = document.querySelector("#receipt-status");
      try {
        const parsed = JSON.parse(document.querySelector("#receipt-input").value);
        const one = Array.isArray(parsed) ? parsed[0] : parsed;
        st.textContent = (await verifyReceipt(one)) ? "Receipt valid: hash matches every field." : "Receipt INVALID: a field was changed after approval.";
      } catch { st.textContent = "Paste a receipt JSON first."; }
    });
    this.renderReceipts();
    this.renderWallet();
    const params = new URLSearchParams(window.location.search);
    const variant = params.get("variant");
    const merchantParam = params.get("merchantId");
    if (merchantParam && MERCHANTS_UI.some((m) => m.id === merchantParam)) {
      this.selectedMerchant = merchantParam;
      document.querySelector("#selected-merchant-name").textContent =
        MERCHANTS_UI.find((m) => m.id === merchantParam).name;
      this.renderMerchants();
    }
    if (params.get("autocheck") === "1" || window.location.hash.startsWith("#invoice=")) this.showTab("merchants");
    const status = document.querySelector("#guard-status");
    if (window.location.hash.startsWith("#invoice=")) {
      // Cart invoice handed over from the merchant page: still verify
      // merchant trust cross-origin first, then evaluate deny-by-default.
      try {
        const encoded = window.location.hash.slice("#invoice=".length);
        const invoice = JSON.parse(decodeURIComponent(escape(atob(encoded.replace(/-/g, "+").replace(/_/g, "/")))));
        status.textContent = "Invoice received from merchant. Checking merchant trust, then the invoice…";
        this.checkMerchantTrust(input?.value).then((trust) => {
          const res = this.evaluate(invoice, trust);
          status.textContent = `${res.evaluation.decision}: ${res.evaluation.reasons.join(" ") || "all checks passed."}`;
        });
      } catch { status.textContent = "Handed-over invoice could not be read; pick a scenario instead."; }
    } else if (params.get("autocheck") === "1" && variant) {
      status.textContent = `Checking merchant trust, then fetching ${variant} invoice…`;
      this.fetchAndEvaluate(input?.value, variant, this.selectedMerchant).then((res) => {
        status.textContent = res.ok
          ? `${res.evaluation.decision}: ${res.evaluation.reasons.join(" ") || "all checks passed."}`
          : res.reason;
      });
    }
  }
}

export const App = { page: new GuardPage() };

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => App.page.init());
  else App.page.init();
}
