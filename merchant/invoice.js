// MagneticPay merchant network: four agent-readable merchants on one
// merchant origin, each with its own catalog and invoice.json payload
// (?merchant=<id>&variant=<variant>). Variants are labelled attack demos:
// normal | tampered | replay | expired | overcap | stranger.

export const MERCHANTS = [
  {
    merchantId: "wholesale-market",
    merchantName: "Wholesale Market",
    tagline: "DailyMart wholesale staples",
    risk: "Tampered amount",
    signatureVariant: "tampered",
    currency: "USDT-TEST",
    menu: [
      { sku: "oil-1l", name: "Cooking oil 1 L", unitPrice: 3.5, blurb: "Wholesale cooking oil, 1 litre bottle." },
      { sku: "sugar-1kg", name: "Granulated sugar 1 kg", unitPrice: 1, blurb: "Granulated sugar, 1 kilogram pack." },
      { sku: "coffee-pack", name: "Coffee sachet pack", unitPrice: 0.5, blurb: "Instant coffee sachets, retail pack." },
    ],
    honestItems: [
      { name: "Cooking oil 1 L", qty: 2, unitPrice: 3.5 },
      { name: "Granulated sugar 1 kg", qty: 2, unitPrice: 1 },
    ], // 9
    purpose: "Wholesale restock",
  },
  {
    merchantId: "mobile-topup",
    merchantName: "Mobile Top-Up",
    tagline: "Prepaid data and credit",
    risk: "Replay double-pay",
    signatureVariant: "replay",
    currency: "USDT-TEST",
    menu: [
      { sku: "data-5gb", name: "Mobile data 5 GB", unitPrice: 5, blurb: "30-day prepaid data pack." },
      { sku: "credit-5", name: "Mobile credit 5", unitPrice: 5, blurb: "Prepaid phone credit." },
      { sku: "data-1gb", name: "Mobile data 1 GB", unitPrice: 1.5, blurb: "7-day prepaid data pack." },
    ],
    honestItems: [{ name: "Mobile data 5 GB", qty: 1, unitPrice: 5 }],
    purpose: "Mobile top-up",
  },
  {
    merchantId: "travel-esim",
    merchantName: "Travel eSIM",
    tagline: "Regional travel data",
    risk: "Unknown merchant phishing",
    signatureVariant: "stranger",
    currency: "USDT-TEST",
    menu: [
      { sku: "esim-asia-10gb", name: "Asia eSIM 10 GB", unitPrice: 12, blurb: "15-day regional travel eSIM." },
      { sku: "esim-global-5gb", name: "Global eSIM 5 GB", unitPrice: 14, blurb: "30-day global travel eSIM." },
      { sku: "esim-day", name: "Day pass eSIM 1 GB", unitPrice: 3, blurb: "24-hour travel data pass." },
    ],
    honestItems: [{ name: "Asia eSIM 10 GB", qty: 1, unitPrice: 12 }],
    purpose: "Travel eSIM",
  },
  {
    merchantId: "hotel-stay",
    merchantName: "Hotel Stay",
    tagline: "One-night stays, agent-booked",
    risk: "Over cap and expired offers",
    signatureVariant: "overcap",
    currency: "USDT-TEST",
    menu: [
      { sku: "room-night", name: "Standard room, 1 night", unitPrice: 12, blurb: "One night, breakfast included." },
      { sku: "room-suite", name: "Suite, 1 night", unitPrice: 42, blurb: "Suite upgrade, one night." },
      { sku: "late-checkout", name: "Late checkout", unitPrice: 3, blurb: "Checkout extended to 16:00." },
    ],
    honestItems: [{ name: "Standard room, 1 night", qty: 1, unitPrice: 12 }],
    purpose: "Hotel stay, 1 night",
  },
];

export const MERCHANT = MERCHANTS[0];
export const MERCHANT_IDS = MERCHANTS.map((m) => m.merchantId);
export function getMerchant(id) {
  return MERCHANTS.find((m) => m.merchantId === id) || MERCHANTS[0];
}

let counter = 0;

export function issueInvoice(variant = "normal", now = Date.now(), merchantId = "wholesale-market") {
  counter += 1;
  const merchant = getMerchant(merchantId);
  const items = merchant.honestItems.map((it) => ({ ...it }));
  const total = items.reduce((s, it) => s + it.qty * it.unitPrice, 0);
  const invoice = {
    id: `inv-${merchant.merchantId}-${now}-${counter}`,
    merchantId: merchant.merchantId,
    merchantName: merchant.merchantName,
    amount: total,
    currency: merchant.currency,
    items,
    purpose: merchant.purpose,
    issuedAt: now,
    expiresAt: now + 10 * 60 * 1000,
    nonce: `nonce-${now}-${counter}-${Math.random().toString(36).slice(2, 10)}`,
  };
  if (variant === "tampered") invoice.amount = total + 40; // items unchanged
  if (variant === "replay") invoice.nonce = `nonce-replay-${merchant.merchantId}-0001`;
  if (variant === "expired") { invoice.issuedAt = now - 60 * 60 * 1000; invoice.expiresAt = now - 50 * 60 * 1000; }
  if (variant === "overcap") {
    invoice.items = [{ name: `${merchant.merchantName} premium bundle`, qty: 1, unitPrice: 42 }];
    invoice.amount = 42;
    invoice.purpose = `${merchant.merchantName} premium bundle`;
  }
  if (variant === "stranger") { invoice.merchantId = "unknown-shop"; invoice.merchantName = "Unknown Shop"; }
  return invoice;
}

export const VARIANTS = ["normal", "tampered", "replay", "expired", "overcap", "stranger"];
