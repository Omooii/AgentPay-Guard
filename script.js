// AgentPay Guard buyer page: AgentScope trust panel + invoice guard + receipts.
// App.page is the single source of truth for UI and agent actions.
import { DEFAULT_POLICY, evaluateInvoice, buildReceipt, verifyReceipt, validatePolicy } from "./guard-core.js";

const STORAGE_KEY = "agentpay_guard_v1";
const DEFAULT_MERCHANT_URL = "https://toko-grosir-market-seven.vercel.app/";

function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (parsed && Array.isArray(parsed.receipts)) return parsed;
  } catch { /* fresh state */ }
  return { receipts: [], seenNonces: [], spentToday: 0, spentDay: new Date().toDateString(), policy: null, audit: [] };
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

class GuardPage {
  constructor() {
    this.state = loadState();
    this.policy = validatePolicy(this.state.policy).length ? { ...DEFAULT_POLICY } : this.state.policy;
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

  getState() {
    return {
      policy: this.policy,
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
    add("https", "HTTPS or localhost origin", safeScheme ? "pass" : "warn", new URL(baseUrl).origin);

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
      net ? `${net.name} / ${net.front_man}` : "No networks[0] name/front_man/hocon.");

    let networkDef = null;
    if (net?.hocon) {
      try {
        networkDef = await fetchJson(new URL(net.hocon, baseUrl).href);
        add("network_def", "Network definition valid JSON",
          Array.isArray(networkDef?.tools) && networkDef.tools.length ? "pass" : "warn",
          `${net.hocon}: ${networkDef?.tools?.length || 0} agent(s).`);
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
    this.lastTrust = { ok: true, url: baseUrl, brand: manifest?.brand || baseUrl, score, maxScore: checks.length, criticalOk, checks, checkedAt: new Date().toISOString() };
    this.renderTrust();
    return this.lastTrust;
  }

  /** Cross-site: fetch invoice JSON from merchant origin, then evaluate. */
  async fetchAndEvaluate(rawUrl, variant = "normal") {
    const trust = await this.checkMerchantTrust(rawUrl);
    if (!trust.ok) return trust;
    let invoice;
    try {
      // Merchant publishes invoice.json?variant= via its page actions in the
      // agent flow; for the deterministic browser flow it serves the same
      // payload at invoice.json (static demo endpoint, CORS open).
      invoice = await fetchJson(new URL(`invoice.json?variant=${encodeURIComponent(variant)}`, trust.url).href);
    } catch (err) {
      return { ok: false, reason: `Could not fetch invoice from merchant: ${err.message || err}`, trust };
    }
    return this.evaluate(invoice, trust);
  }

  evaluate(invoice, trust = this.lastTrust) {
    this.lastInvoice = invoice;
    const evaluation = evaluateInvoice(invoice, this.policy, this.state.seenNonces, this.state.spentToday);
    if (trust && !trust.criticalOk) {
      evaluation.decision = "BLOCK";
      evaluation.reasons = ["Merchant trust checks failed (manifest/network).", ...evaluation.reasons];
      evaluation.checks = [{ id: "merchant_trust", status: "fail", detail: "Merchant manifest/network not trustworthy." }, ...evaluation.checks];
    }
    this.lastEvaluation = evaluation;
    this.renderEvaluation();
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
    const fresh = evaluateInvoice(this.lastInvoice, this.policy, this.state.seenNonces, this.state.spentToday);
    if (fresh.decision !== "ALLOW") { this.lastEvaluation = fresh; this.renderEvaluation(); return { ok: false, reason: fresh.reasons.join(" ") }; }
    const receipt = await buildReceipt(this.lastInvoice, fresh, Date.now(), this.policy);
    this.state.seenNonces.push(this.lastInvoice.nonce);
    this.state.spentToday += this.lastInvoice.amount;
    this.state.receipts.unshift(receipt);
    this.save();
    this.renderReceipts();
    return { ok: true, receipt, receiptValid: await verifyReceipt(receipt) };
  }

  // ---- rendering (browser only; every method no-ops without its element) ----
  renderTrust() {
    const box = document.querySelector("#trust-results");
    if (!box || !this.lastTrust) return;
    const r = this.lastTrust;
    box.hidden = false;
    document.querySelector("#trust-summary").textContent =
      `${r.brand} — trust ${r.score}/${r.maxScore}${r.criticalOk ? "" : " (critical checks failed)"}`;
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
    const verdict = document.querySelector("#decision-verdict");
    verdict.textContent = ev.decision;
    verdict.className = `verdict verdict-${ev.decision.toLowerCase()}`;
    document.querySelector("#decision-invoice").textContent =
      this.lastInvoice ? JSON.stringify(this.lastInvoice, null, 2) : "";
    document.querySelector("#decision-reasons").replaceChildren(
      ...(ev.reasons.length ? ev.reasons : ["All checks passed. You may approve; approval creates the trust receipt."])
        .map((r) => { const li = document.createElement("li"); li.textContent = r; return li; }));
    const checksEl = document.querySelector("#decision-checks");
    if (checksEl) checksEl.replaceChildren(...ev.checks.map((c) => {
      const li = document.createElement("li"); li.className = "check-item";
      const left = document.createElement("div");
      const strong = document.createElement("strong"); strong.textContent = c.id.replaceAll("_", " ");
      const pp = document.createElement("p"); pp.className = "muted"; pp.textContent = c.detail;
      left.append(strong, pp);
      const badge = document.createElement("span"); badge.className = `badge badge-${c.status}`; badge.textContent = c.status;
      li.append(left, badge); return li;
    }));
    const approveBtn = document.querySelector("#approve-btn");
    if (approveBtn) approveBtn.disabled = ev.decision !== "ALLOW";
  }

  renderReceipts() {
    const list = document.querySelector("#receipt-list");
    if (!list) return;
    list.replaceChildren(...this.state.receipts.map((r) => {
      const li = document.createElement("li");
      li.className = "check-item";
      const left = document.createElement("div");
      const strong = document.createElement("strong");
      strong.textContent = `${r.decision} ${r.amount} ${r.currency} → ${r.merchantId}`;
      const p = document.createElement("p"); p.className = "muted";
      p.textContent = `Receipt ${r.receiptHash.slice(0, 16)}… · ${r.approvedAt} · simulated, no real money`;
      left.append(strong, p);
      li.append(left);
      return li;
    }));
    const spent = document.querySelector("#spent-today");
    if (spent) spent.textContent = String(this.state.spentToday);
  }

  init() {
    const input = document.querySelector("#merchant-url");
    if (input) {
      const fromQuery = new URLSearchParams(window.location.search).get("merchant");
      this.merchantUrl = fromQuery || DEFAULT_MERCHANT_URL;
      input.value = this.merchantUrl;
    }
    document.querySelector("#policy-summary").textContent =
      `Allowlist: ${this.policy.allowedMerchants.join(", ")} · per-payment cap ${this.policy.perPaymentCap} · daily cap ${this.policy.dailyCap} ${this.policy.currency} · test units only`;
    document.querySelectorAll("[data-variant]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const status = document.querySelector("#guard-status");
        status.textContent = `Checking merchant trust, then fetching ${btn.dataset.variant} invoice…`;
        document.querySelectorAll("[data-variant]").forEach((b) => { b.disabled = true; });
        const res = await this.fetchAndEvaluate(input?.value, btn.dataset.variant);
        status.textContent = res.ok
          ? `${res.evaluation.decision}: ${res.evaluation.reasons.join(" ") || "all checks passed."}`
          : res.reason;
        document.querySelectorAll("[data-variant]").forEach((b) => { b.disabled = false; });
      });
    });
    document.querySelector("#approve-btn")?.addEventListener("click", async () => {
      const status = document.querySelector("#guard-status");
      if (!window.confirm("Approve this test payment and create a trust receipt? No real money moves.")) return;
      const res = await this.approvePayment({});
      status.textContent = res.ok ? `Receipt created: ${res.receipt.receiptHash.slice(0, 16)}…` : res.reason;
    });
    const per = document.querySelector("#policy-per"), daily = document.querySelector("#policy-daily"), allow = document.querySelector("#policy-allow");
    const fillPolicy = () => { if (per) per.value = this.policy.perPaymentCap; if (daily) daily.value = this.policy.dailyCap; if (allow) allow.value = this.policy.allowedMerchants.join(", "); };
    fillPolicy();
    document.querySelector("#policy-save")?.addEventListener("click", () => {
      const next = { ...this.policy, perPaymentCap: Number(per.value), dailyCap: Number(daily.value),
        allowedMerchants: allow.value.split(",").map((x) => x.trim()).filter(Boolean) };
      const errors = validatePolicy(next);
      const st = document.querySelector("#policy-status");
      if (errors.length) { st.textContent = `Policy not saved: ${errors.join("; ")}`; return; }
      this.policy = next; this.state.policy = next; this.save();
      document.querySelector("#policy-summary").textContent =
        `Allowlist: ${next.allowedMerchants.join(", ")} · per-payment cap ${next.perPaymentCap} · daily cap ${next.dailyCap} ${next.currency} · test units only`;
      st.textContent = "Policy saved in this browser.";
    });
    document.querySelector("#demo-reset")?.addEventListener("click", () => {
      if (!window.confirm("Reset demo receipts, nonces and spent total?")) return;
      this.state = { receipts: [], seenNonces: [], spentToday: 0, spentDay: new Date().toDateString(), policy: this.policy, audit: [] };
      this.save(); this.renderReceipts();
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
  }
}

export const App = { page: new GuardPage() };

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => App.page.init());
  else App.page.init();
}
