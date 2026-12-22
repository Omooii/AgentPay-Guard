// Toko/Grosir Market merchant page logic. App.page is shared by UI and agent actions.
import { MERCHANT, issueInvoice, VARIANTS } from "./invoice.js";

class MerchantPage {
  constructor() {
    this.lastInvoice = null;
  }
  getState() {
    return {
      merchantId: MERCHANT.merchantId,
      merchantName: MERCHANT.merchantName,
      currency: MERCHANT.currency,
      menu: MERCHANT.menu,
      invoiceVariants: VARIANTS,
      lastInvoice: this.lastInvoice,
      note: "Demo merchant. Invoices are test stablecoin units; no real money moves.",
    };
  }
  getInvoice(variant = "normal") {
    const v = VARIANTS.includes(variant) ? variant : "normal";
    this.lastInvoice = issueInvoice(v);
    this.renderInvoice();
    return this.lastInvoice;
  }
  renderInvoice() {
    const el = document.querySelector("#invoice-json");
    if (el && this.lastInvoice) el.textContent = JSON.stringify(this.lastInvoice, null, 2);
  }
  init() {
    const menu = document.querySelector("#menu-list");
    if (menu) {
      menu.replaceChildren(...MERCHANT.menu.map((m) => {
        const li = document.createElement("li");
        li.textContent = `${m.name} — ${m.unitPrice} ${MERCHANT.currency}`;
        return li;
      }));
    }
    document.querySelectorAll("[data-variant]").forEach((btn) => {
      btn.addEventListener("click", () => this.getInvoice(btn.dataset.variant));
    });
    this.getInvoice("normal");
  }
}

export const App = { page: new MerchantPage() };

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => App.page.init());
  else App.page.init();
}
