// MagneticPay merchant network page logic. App.page is shared by UI and agent actions.
import { MERCHANT, MERCHANTS, getMerchant, issueInvoice, VARIANTS } from "./invoice.js";

const BUYER_URL = "https://agentpay-guard-pied.vercel.app/";

class MerchantPage {
  constructor() {
    this.lastInvoice = null;
    this.lastVariant = "normal";
    this.cart = new Map(); // sku -> qty
    this.selectedMerchant = MERCHANT.merchantId;
  }
  merchant() { return getMerchant(this.selectedMerchant); }
  getState() {
    const m = this.merchant();
    return {
      brand: "MagneticPay Merchants",
      merchants: MERCHANTS.map(({ merchantId, merchantName, tagline, risk, signatureVariant }) =>
        ({ merchantId, merchantName, tagline, risk, signatureVariant })),
      merchantId: m.merchantId,
      merchantName: m.merchantName,
      currency: m.currency,
      menu: m.menu,
      catalog: m.menu,
      cart: [...this.cart.entries()].map(([sku, qty]) => ({ sku, qty })),
      invoiceVariants: VARIANTS,
      lastInvoice: this.lastInvoice,
      note: "Demo merchant. Invoices are test stablecoin units; no real money moves.",
    };
  }
  getInvoice(variant = "normal", merchantId = this.selectedMerchant) {
    const v = VARIANTS.includes(variant) ? variant : "normal";
    this.selectedMerchant = getMerchant(merchantId).merchantId;
    this.lastVariant = v;
    this.lastInvoice = issueInvoice(v, Date.now(), this.selectedMerchant);
    this.renderInvoice();
    return this.lastInvoice;
  }
  issueCartInvoice() {
    const m = this.merchant();
    const items = m.menu
      .filter((m) => (this.cart.get(m.sku) || 0) > 0)
      .map((m) => ({ name: m.name, qty: this.cart.get(m.sku), unitPrice: m.unitPrice }));
    if (!items.length) return null;
    const now = Date.now();
    this.lastVariant = "cart";
    this.lastInvoice = {
      id: `inv-cart-${now}`,
      merchantId: m.merchantId,
      merchantName: m.merchantName,
      amount: items.reduce((s, it) => s + it.qty * it.unitPrice, 0),
      currency: m.currency,
      items,
      purpose: m.purpose,
      issuedAt: now,
      expiresAt: now + 10 * 60 * 1000,
      nonce: `nonce-cart-${now}-${Math.random().toString(36).slice(2, 10)}`,
    };
    this.renderInvoice();
    return this.lastInvoice;
  }
  verifyUrl() {
    const merchant = encodeURIComponent(window.location.origin + "/");
    if (this.lastVariant === "cart" && this.lastInvoice) {
      const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(this.lastInvoice))))
        .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      return `${BUYER_URL}?merchant=${merchant}&merchantId=${encodeURIComponent(this.selectedMerchant)}#invoice=${encoded}`;
    }
    return `${BUYER_URL}?merchant=${merchant}&merchantId=${encodeURIComponent(this.selectedMerchant)}&variant=${encodeURIComponent(this.lastVariant)}&autocheck=1`;
  }
  renderInvoice() {
    const inv = this.lastInvoice;
    const raw = document.querySelector("#invoice-json");
    if (raw && inv) raw.textContent = JSON.stringify(inv, null, 2);
    const link = document.querySelector("#verify-link");
    if (link && inv) link.href = this.verifyUrl();
    const card = document.querySelector("#invoice-card");
    if (!card || !inv) return;
    card.replaceChildren();
    const head = document.createElement("div"); head.className = "inv-head";
    const who = document.createElement("strong"); who.textContent = inv.merchantName || inv.merchantId;
    const pill = document.createElement("span");
    pill.className = `badge ${this.lastVariant === "normal" || this.lastVariant === "cart" ? "badge-pass" : "badge-warn"}`;
    pill.textContent = this.lastVariant === "cart" ? "cart invoice" : this.lastVariant;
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
    meta.textContent = `Invoice ${inv.id} · nonce ${String(inv.nonce || "").slice(0, 24)}… · expires ${new Date(inv.expiresAt).toLocaleTimeString()} · not yet verified by buyer`;
    card.append(head, total, items, meta);
  }
  renderCart() {
    const summary = document.querySelector("#cart-summary");
    const issueBtn = document.querySelector("#cart-issue");
    let count = 0, total = 0;
    for (const m of this.merchant().menu) {
      const qty = this.cart.get(m.sku) || 0;
      count += qty; total += qty * m.unitPrice;
      const qtyEl = document.querySelector(`[data-qty-for="${m.sku}"]`);
      if (qtyEl) qtyEl.textContent = qty ? `In cart: ${qty}` : "";
    }
    if (summary) summary.textContent = count
      ? `Cart: ${count} item(s), total ${total.toFixed(2)} ${this.merchant().currency} (simulated).`
      : "Cart is empty.";
    if (issueBtn) issueBtn.disabled = count === 0;
  }
  renderMerchants() {
    const grid = document.querySelector("#merchant-grid");
    if (!grid) return;
    grid.replaceChildren(...MERCHANTS.map((m) => {
      const card = document.createElement("article");
      card.className = `merchant-card${m.merchantId === this.selectedMerchant ? " is-selected" : ""}`;
      const h = document.createElement("h3"); h.textContent = m.merchantName;
      const tag = document.createElement("p"); tag.className = "muted"; tag.textContent = m.tagline;
      const risk = document.createElement("span"); risk.className = "badge badge-warn"; risk.textContent = m.risk;
      const btn = document.createElement("button"); btn.type = "button";
      btn.textContent = m.merchantId === this.selectedMerchant ? "Selected" : "Select merchant";
      const select = () => {
        this.selectedMerchant = m.merchantId;
        this.cart.clear();
        this.renderMerchants(); this.renderCatalog(); this.renderCart();
        this.getInvoice("normal");
      };
      btn.addEventListener("click", select);
      card.addEventListener("click", (e) => { if (e.target !== btn) select(); });
      card.append(h, tag, risk, btn);
      return card;
    }));
  }
  renderCatalog() {
    const merchant = this.merchant();
    const heading = document.querySelector("#catalog-heading");
    if (heading) heading.textContent = `${merchant.merchantName} catalog`;
    const menu = document.querySelector("#menu-list");
    if (menu) {
      menu.replaceChildren(...merchant.menu.map((m) => {
        const card = document.createElement("article");
        card.className = "product-card";
        const h = document.createElement("h3"); h.textContent = m.name;
        const blurb = document.createElement("p"); blurb.className = "muted"; blurb.textContent = m.blurb || "";
        const price = document.createElement("p"); price.className = "price";
        price.textContent = `${m.unitPrice} ${merchant.currency}`;
        const qty = document.createElement("p"); qty.className = "qty"; qty.dataset.qtyFor = m.sku;
        const btn = document.createElement("button");
        btn.type = "button"; btn.textContent = "Add to cart";
        btn.addEventListener("click", () => {
          this.cart.set(m.sku, (this.cart.get(m.sku) || 0) + 1);
          this.renderCart();
        });
        card.append(h, blurb, price, qty, btn);
        return card;
      }));
    }
  }
  init() {
    this.renderMerchants();
    this.renderCatalog();
    document.querySelector("#cart-issue")?.addEventListener("click", () => {
      if (this.issueCartInvoice()) {
        document.querySelector("#invoice")?.scrollIntoView({ behavior: "smooth" });
      }
    });
    document.querySelectorAll("[data-variant]").forEach((btn) => {
      btn.addEventListener("click", () => this.getInvoice(btn.dataset.variant));
    });
    this.renderCart();
    this.getInvoice("normal");
  }
}

export const App = { page: new MerchantPage() };

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => App.page.init());
  else App.page.init();
}
