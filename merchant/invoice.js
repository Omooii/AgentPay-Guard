// Toko/Grosir Market merchant invoice issuer (demo merchant site).
// Variants exist so the buyer guard can be shown blocking attacks:
// normal | tampered (amount != items) | replay (fixed nonce) |
// expired | overcap | stranger (merchant not allowlisted).

export const MERCHANT = {
  merchantId: "toko-grosir-market",
  merchantName: "Toko/Grosir Market",
  currency: "USDT-TEST",
  menu: [
    { name: "Minyak goreng 1 L", unitPrice: 3.5 },
    { name: "Gula pasir 1 kg", unitPrice: 1 },
    { name: "Kopi sachet (renteng)", unitPrice: 0.5 },
  ],
};

let counter = 0;

export function issueInvoice(variant = "normal", now = Date.now()) {
  counter += 1;
  const items = [
    { name: "Minyak goreng 1 L", qty: 2, unitPrice: 3.5 },
    { name: "Gula pasir 1 kg", qty: 2, unitPrice: 1 },
  ];
  const total = items.reduce((s, it) => s + it.qty * it.unitPrice, 0); // 9
  const invoice = {
    id: `inv-${now}-${counter}`,
    merchantId: MERCHANT.merchantId,
    merchantName: MERCHANT.merchantName,
    amount: total,
    currency: MERCHANT.currency,
    items,
    purpose: "Wholesale restock",
    issuedAt: now,
    expiresAt: now + 10 * 60 * 1000,
    nonce: `nonce-${now}-${counter}-${Math.random().toString(36).slice(2, 10)}`,
  };
  if (variant === "tampered") invoice.amount = total + 40; // items still sum to 9
  if (variant === "replay") invoice.nonce = "nonce-replay-fixed-0001";
  if (variant === "expired") { invoice.issuedAt = now - 60 * 60 * 1000; invoice.expiresAt = now - 50 * 60 * 1000; }
  if (variant === "overcap") {
    invoice.items = [{ name: "Bulk wholesale order", qty: 1, unitPrice: 90 }];
    invoice.amount = 90;
    invoice.purpose = "Bulk wholesale order";
  }
  if (variant === "stranger") { invoice.merchantId = "unknown-shop"; invoice.merchantName = "Unknown Shop"; }
  return invoice;
}

export const VARIANTS = ["normal", "tampered", "replay", "expired", "overcap", "stranger"];
