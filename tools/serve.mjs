// Local two-origin deploy test: buyer :8081, merchant :8082 (cross-origin).
// Static files + CORS + merchant /invoice.json?variant= endpoint.
// Usage: node tools/serve.mjs   (Ctrl-C to stop)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { issueInvoice, VARIANTS, MERCHANT_IDS, getMerchant } from "../merchant/invoice.js";

const ROOT = new URL("..", import.meta.url).pathname;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".md": "text/markdown", ".txt": "text/plain" };

function makeServer(dir, isMerchant) {
  return createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Cache-Control", "no-store");
    if (req.method === "OPTIONS") return res.writeHead(204).end();
    if (isMerchant && url.pathname === "/invoice.json") {
      res.writeHead(200, { "Content-Type": "application/json" });
      if (url.searchParams.get("catalog")) {
        const m = getMerchant(url.searchParams.get("catalog"));
        return res.end(JSON.stringify({ merchantId: m.merchantId, merchantName: m.merchantName, currency: m.currency, catalog: m.menu }));
      }
      const variant = VARIANTS.includes(url.searchParams.get("variant")) ? url.searchParams.get("variant") : "normal";
      const merchant = MERCHANT_IDS.includes(url.searchParams.get("merchant")) ? url.searchParams.get("merchant") : "wholesale-market";
      return res.end(JSON.stringify(issueInvoice(variant, Date.now(), merchant)));
    }
    let path = decodeURIComponent(url.pathname);
    if (path.endsWith("/")) path += "index.html";
    const file = normalize(join(dir, path));
    if (!file.startsWith(dir)) return res.writeHead(403).end("forbidden");
    try {
      const body = await readFile(file);
      res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" });
      res.end(body);
    } catch {
      res.writeHead(404).end("not found");
    }
  });
}

makeServer(ROOT, false).listen(8081, "127.0.0.1", () => console.log("buyer    http://127.0.0.1:8081/"));
makeServer(join(ROOT, "merchant"), true).listen(8082, "127.0.0.1", () => console.log("merchant http://127.0.0.1:8082/"));
