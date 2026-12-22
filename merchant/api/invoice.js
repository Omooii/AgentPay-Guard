// Vercel serverless invoice endpoint:
// GET /invoice.json?merchant=hotel-stay&variant=overcap
// GET /invoice.json?catalog=hotel-stay  -> catalog JSON
// CORS open: invoices are public, contain no secrets; buyer guard verifies.
import { issueInvoice, VARIANTS, MERCHANT_IDS, getMerchant } from "../invoice.js";

export default function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.query.catalog) {
    const m = getMerchant(req.query.catalog);
    return res.status(200).json({ merchantId: m.merchantId, merchantName: m.merchantName, currency: m.currency, catalog: m.menu });
  }
  const variant = VARIANTS.includes(req.query.variant) ? req.query.variant : "normal";
  const merchant = MERCHANT_IDS.includes(req.query.merchant) ? req.query.merchant : "wholesale-market";
  return res.status(200).json(issueInvoice(variant, Date.now(), merchant));
}
