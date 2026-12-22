// Vercel serverless invoice endpoint: GET /invoice.json?variant=normal
// (rewritten to /api/invoice). CORS open: invoices are public, signed by
// policy checks on the buyer side, and contain no secrets.
import { issueInvoice, VARIANTS } from "../invoice.js";

export default function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  const variant = VARIANTS.includes(req.query.variant) ? req.query.variant : "normal";
  return res.status(200).json(issueInvoice(variant));
}
