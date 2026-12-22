// MagneticPay core: deterministic invoice policy + trust receipt.
// Pure logic, shared by the buyer page, its agent actions, and Node tests.
// No real money moves here. Amounts are test stablecoin units, labelled as such.

export const DEFAULT_POLICY = {
  currency: "USDT-TEST",
  perPaymentCap: 15,
  dailyCap: 35,
  allowedMerchants: ["wholesale-market", "mobile-topup", "travel-esim", "hotel-stay", "toko-grosir-market"],
  simulatedBalance: 125,
  vaultLocked: 40,
  trustBond: 50,
  autoApproveCap: 5,
  maxInvoiceAgeMs: 15 * 60 * 1000,
  clockSkewMs: 60 * 1000,
};

export function validatePolicy(policy) {
  const errors = [];
  if (!policy || typeof policy !== "object") return ["Policy must be an object."];
  if (typeof policy.currency !== "string" || !policy.currency) errors.push("currency required");
  if (!isFiniteNumber(policy.perPaymentCap) || policy.perPaymentCap <= 0) errors.push("perPaymentCap must be > 0");
  if (!isFiniteNumber(policy.dailyCap) || policy.dailyCap < policy.perPaymentCap) errors.push("dailyCap must be >= perPaymentCap");
  if (!Array.isArray(policy.allowedMerchants) || !policy.allowedMerchants.length || policy.allowedMerchants.some(m=>typeof m!=="string"||!m)) errors.push("allowedMerchants must be non-empty strings");
  if (policy.simulatedBalance !== undefined && (!isFiniteNumber(policy.simulatedBalance) || policy.simulatedBalance < 0)) errors.push("simulatedBalance must be >= 0");
  for (const k of ["vaultLocked", "trustBond", "autoApproveCap"])
    if (policy[k] !== undefined && (!isFiniteNumber(policy[k]) || policy[k] < 0)) errors.push(`${k} must be >= 0`);
  if (isFiniteNumber(policy.simulatedBalance) && isFiniteNumber(policy.vaultLocked) && isFiniteNumber(policy.trustBond)
      && policy.vaultLocked + policy.trustBond > policy.simulatedBalance)
    errors.push("vaultLocked + trustBond cannot exceed simulatedBalance");
  if (!isFiniteNumber(policy.maxInvoiceAgeMs) || policy.maxInvoiceAgeMs <= 0) errors.push("maxInvoiceAgeMs must be > 0");
  if (!isFiniteNumber(policy.clockSkewMs) || policy.clockSkewMs < 0) errors.push("clockSkewMs must be >= 0");
  return errors;
}

function isFiniteNumber(v) {
  return typeof v === "number" && Number.isFinite(v);
}

export function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
}

export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Trust Bond tier raises the $5 base auto-approve cap: >=50 -> +10, >=25 -> +5. */
export function effectivePerPaymentCap(policy = DEFAULT_POLICY) {
  if (!isFiniteNumber(policy.autoApproveCap)) return policy.perPaymentCap;
  const bonus = (policy.trustBond || 0) >= 50 ? 10 : (policy.trustBond || 0) >= 25 ? 5 : 0;
  return Math.min(policy.perPaymentCap, policy.autoApproveCap + bonus);
}
/** Agent-spendable = simulated balance minus Allowance Vault minus Trust Bond. */
export function spendableBalance(policy = DEFAULT_POLICY) {
  if (!isFiniteNumber(policy.simulatedBalance)) return Infinity;
  return Math.max(0, policy.simulatedBalance - (policy.vaultLocked || 0) - (policy.trustBond || 0));
}

/**
 * Evaluate an invoice against policy. Deny by default: any missing or
 * malformed field blocks. Returns {decision, reasons[], checks[]}.
 * seenNonces: iterable of nonce strings already paid/approved.
 * spentToday: amount already approved today (same currency).
 */
export function evaluateInvoice(invoice, policy = DEFAULT_POLICY, seenNonces = [], spentToday = 0, now = Date.now()) {
  const reasons = [];
  const checks = [];
  const add = (id, ok, detail) => {
    checks.push({ id, status: ok ? "pass" : "fail", detail });
    if (!ok) reasons.push(detail);
  };

  const inv = invoice && typeof invoice === "object" ? invoice : {};
  const schemaOk =
    typeof inv.id === "string" && inv.id.length > 0 &&
    typeof inv.merchantId === "string" && inv.merchantId.length > 0 &&
    typeof inv.nonce === "string" && inv.nonce.length >= 8 &&
    isFiniteNumber(inv.amount) &&
    typeof inv.currency === "string" &&
    isFiniteNumber(inv.issuedAt) && isFiniteNumber(inv.expiresAt) &&
    Array.isArray(inv.items) && inv.items.length > 0 &&
    inv.items.every((it) => it && typeof it.name === "string" && isFiniteNumber(it.qty) && isFiniteNumber(it.unitPrice));
  add("schema", schemaOk, schemaOk ? "Invoice schema complete." : "Invoice is missing or malforming required fields.");
  if (!schemaOk) return { decision: "BLOCK", reasons, checks };

  const allowed = policy.allowedMerchants.includes(inv.merchantId);
  add("allowlist", allowed, allowed ? `Merchant ${inv.merchantId} is allowlisted.` : `Merchant ${inv.merchantId} is not on your allowlist.`);

  const currencyOk = inv.currency === policy.currency;
  add("currency", currencyOk, currencyOk ? `Currency ${inv.currency}.` : `Currency ${inv.currency} is not ${policy.currency}.`);

  const amountOk = inv.amount > 0;
  add("amount_positive", amountOk, amountOk ? `Amount ${inv.amount}.` : "Amount must be greater than zero.");

  const itemsTotal = inv.items.reduce((sum, it) => sum + it.qty * it.unitPrice, 0);
  const mismatch = Math.abs(itemsTotal - inv.amount) > 0.005;
  add("amount_matches_items", !mismatch,
    mismatch ? `Amount ${inv.amount} does not match items total ${itemsTotal.toFixed(2)}.` : "Amount matches the itemised total.");

  const effCap = effectivePerPaymentCap(policy);
  const perCapOk = inv.amount <= effCap;
  add("per_payment_cap", perCapOk,
    perCapOk ? `Within auto-approve cap ${effCap} (base ${policy.autoApproveCap ?? effCap} + Trust Bond tier).`
             : `Amount ${inv.amount} exceeds auto-approve cap ${effCap}.`);

  const dailyOk = spentToday + inv.amount <= policy.dailyCap;
  add("daily_cap", dailyOk,
    dailyOk ? `Within daily cap ${policy.dailyCap} (spent ${spentToday}).` : `Daily cap ${policy.dailyCap} would be exceeded (spent ${spentToday}).`);

  if (isFiniteNumber(policy.simulatedBalance)) {
    const balanceOk = inv.amount <= policy.simulatedBalance;
    add("policy_wallet_balance", balanceOk,
      balanceOk ? `Within simulated MagneticPay balance ${policy.simulatedBalance}.` : `Amount ${inv.amount} exceeds simulated MagneticPay balance ${policy.simulatedBalance}.`);
    const spendable = spendableBalance(policy);
    const vaultOk = inv.amount <= spendable;
    add("allowance_vault", vaultOk,
      vaultOk ? `Within agent-spendable ${spendable} (Allowance Vault ${policy.vaultLocked || 0} and Trust Bond ${policy.trustBond || 0} stay locked).`
              : `Amount ${inv.amount} exceeds agent-spendable ${spendable}; Allowance Vault and Trust Bond are locked.`);
  }

  const notExpired = now <= inv.expiresAt;
  add("not_expired", notExpired, notExpired ? "Invoice not expired." : "Invoice has expired.");

  const notFuture = inv.issuedAt <= now + policy.clockSkewMs;
  add("not_future", notFuture, notFuture ? "Issue time sane." : "Invoice issue time is in the future.");

  const fresh = now - inv.issuedAt <= policy.maxInvoiceAgeMs;
  add("fresh", fresh, fresh ? "Invoice is fresh." : "Invoice is too old; ask the merchant to re-issue.");

  const replay = new Set(seenNonces).has(inv.nonce);
  add("nonce_not_replayed", !replay, replay ? "Nonce already used: replay blocked." : "Nonce not seen before.");

  return { decision: reasons.length === 0 ? "ALLOW" : "BLOCK", reasons, checks };
}

/** Build a verifiable trust receipt for an approved invoice. */
export async function buildReceipt(invoice, evaluation, approvedAt = Date.now(), policy = DEFAULT_POLICY) {
  const body = {
    type: "magneticpay-trust-receipt/v1",
    invoiceId: invoice.id,
    merchantId: invoice.merchantId,
    amount: invoice.amount,
    currency: invoice.currency,
    nonce: invoice.nonce,
    decision: evaluation.decision,
    checks: evaluation.checks.map((c) => `${c.id}:${c.status}`),
    invoiceHash: await sha256Hex(canonicalJson(invoice)),
    policy: { currency: policy.currency, perPaymentCap: policy.perPaymentCap, dailyCap: policy.dailyCap, allowedMerchants: [...policy.allowedMerchants], vaultLocked: policy.vaultLocked || 0, trustBond: policy.trustBond || 0, autoApproveCap: policy.autoApproveCap ?? policy.perPaymentCap },
    approvedAt: new Date(approvedAt).toISOString(),
    settlement: "simulated-test-stablecoin-no-real-money",
  };
  const hash = await sha256Hex(canonicalJson(body));
  return { ...body, receiptHash: hash };
}

export async function verifyReceipt(receipt) {
  if (!receipt || typeof receipt.receiptHash !== "string") return false;
  const { receiptHash, deviceSignature, devicePublicKey, ...body } = receipt;
  return (await sha256Hex(canonicalJson(body))) === receiptHash;
}

/** Deterministic AI Coach explainer: plain language, no LLM key needed. */
export function coachExplain(invoice, evaluation, policy = DEFAULT_POLICY) {
  if (!invoice || !evaluation) return "Pick a merchant and request an invoice. I will explain the risk before any approval.";
  const name = invoice.merchantName || invoice.merchantId || "Merchant";
  const amt = `${invoice.amount} ${invoice.currency || policy.currency}`;
  if (evaluation.decision === "ALLOW")
    return `${name} invoice is ${amt}, inside your ${effectivePerPaymentCap(policy)} auto-approve cap and ${spendableBalance(policy)} agent-spendable balance. Safe to approve; a signed receipt will be created.`;
  return `${name} invoice is ${amt} — BLOCKED. ${evaluation.reasons[0] || "A policy check failed."} Your Allowance Vault (${policy.vaultLocked || 0}) and Trust Bond (${policy.trustBond || 0}) were not touched.`;
}

/** Deterministic limit recommendation from receipt/audit history. Human applies it. */
export function optimizeLimits(policy = DEFAULT_POLICY, receipts = [], audit = []) {
  const amounts = receipts.map((r) => r.amount).filter(isFiniteNumber);
  const blocked = audit.filter((a) => a.decision === "BLOCK").length;
  const typical = amounts.length ? Math.max(...amounts) : 12;
  const recommended = {
    perPaymentCap: Math.min(15, Math.max(5, Math.ceil(typical))),
    dailyCap: 35, vaultLocked: 40, trustBond: 50, autoApproveCap: 5,
  };
  // The Trust Bond tier alone would allow 15, but the recommended hard
  // per-payment cap is the binding limit, so the effective auto-approve
  // cap must be reported as that same number everywhere.
  const effectiveAutoApproveCap = effectivePerPaymentCap(recommended);
  return {
    recommended,
    effectiveAutoApproveCap,
    reason: `Largest approved payment so far: ${amounts.length ? typical : "none yet"}; blocked attempts logged: ${blocked}. Keep base auto-approve at 5 and a 50 Trust Bond (tier ceiling 15), but set the per-payment hard cap to ${recommended.perPaymentCap}, so the effective auto-approve cap is ${effectiveAutoApproveCap}. Lock 40 in the Allowance Vault and cap the agent at 35 per day. Only you can apply this — the agent cannot raise its own limits.`,
  };
}
