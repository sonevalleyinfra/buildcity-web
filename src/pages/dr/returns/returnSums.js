// What a return is worth. The formulas are locked in docs/rules.md, section 1; the server works them out again on saving.
import { isLoose, unitWord } from "../../../utils/steelPricing.js";

const amount = (value) => Math.max(0, Number(value) || 0);

/** What is wrong with a typed number of units, "" when nothing is */
function problemWith(text, most, unit) {
  const typed = Number(text || 0);
  if (!Number.isFinite(typed) || typed < 0) return "Enter a number.";
  if (!Number.isInteger(typed)) return `Enter a whole number${unit ? ` of ${unit}` : ""}. Parts can't be returned.`;
  if (typed > most) return `Only ${most} can come back.`;
  return "";
}

/**
 * The lines of a delivered order. typed: { key: what is in its box }. Each line: ordered, before (came back earlier),
 * most (can still come back), back (comes back now, 0 while there is a problem), rate, value and problem.
 */
export function returnLines(order, typed) {
  return (order.items || []).map((item) => {
    const key = item.id || item.vendorProductId || item.productName;
    const ordered = Number(item.quantity || 1);
    const before = Number(order.returnedQtyMap?.[key] || 0);
    const isUnloaded = isLoose(item.sellUnit); // rule 7.7: sand and gitti are not taken back once unloaded
    const most = isUnloaded ? 0 : Math.max(0, ordered - before);
    const text = String(typed[key] ?? "0").trim();
    const problem = problemWith(text, most, item.sellUnit && unitWord(item.sellUnit));
    const back = problem ? 0 : Number(text);
    const rate = Number(item.priceAtPurchase || item.price || 0);
    return { key, item, name: item.productName || item.name, ordered, before, isUnloaded, most, text, problem, back, rate, value: back * rate };
  });
}

/**
 * The money of a return. cashback and charge are the typed amounts to take off; an empty cashback means its share of the
 * cashback. cash is what the customer gets in hand: returned material, less the wallet money and coupon that paid for it,
 * less the cashback that stays in the wallet, less the charge.
 */
export function returnSums(order, lines, { cashback = "", charge = "" } = {}) {
  const material = lines.reduce((sum, l) => sum + l.ordered * l.rate, 0);
  const delivery = amount(order.deliveryFee);
  const walletPaid = amount(order.walletDiscount);
  const coupon = amount(order.discountAmount);
  const notCash = Math.min(material, walletPaid + coupon);

  const returned = lines.reduce((sum, l) => sum + l.value, 0);
  const share = material > 0 ? Math.min(1, returned / material) : 0;
  const walletBack = share * walletPaid;
  const refundable = Math.max(0, returned - share * notCash);

  const cashbackLeft = amount(order.remainingCashbackToDeduct ?? order.cashbackEarned);
  const cashbackKept = Math.min(refundable, cashback === "" ? share * cashbackLeft : Math.min(amount(cashback), cashbackLeft));
  const chargeTaken = amount(charge);
  return {
    material,
    delivery,
    walletPaid,
    coupon,
    paidInCash: material - notCash + delivery,
    cashbackLeft,
    returned,
    walletBack,
    couponPart: Math.max(0, share * notCash - walletBack),
    cashbackKept,
    chargeTaken,
    beforeCharge: refundable - cashbackKept,
    cash: Math.max(0, refundable - cashbackKept - chargeTaken),
    inWallet: cashbackKept + walletBack,
  };
}
