// One order status change = one transaction. The order row is locked first, so two people acting at the same moment
// queue up and the second one sees what the first one did. Stock, wallet money and cashback therefore move once or not at all.
const { isLoose } = require("./steelPricing");
const { tinLitres } = require("./paintPricing");
const { orderLabel } = require("./orderNumber");

const ORDER_STATUSES = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "COMPLETED", "CANCELLED"];

// Published terms, section 4: customers can cancel any time before dispatch (src/data/legalPolicies.js).
// Must match CUSTOMER_CANCEL_STATUSES in src/utils/orderActions.js.
const CUSTOMER_CANCEL_STATUSES = ["PENDING", "CONFIRMED", "PROCESSING"];

// Wallet money that came off an order's bill and went back when it was cancelled
const ORDER_REFUND = "ORDER_REFUND";
// Rows POST /returns writes when it gives wallet money back. They are found again by these first words, so never reword them.
const RETURN_REFUND_TEXT = "Return Wallet Refund";
const RETURN_REFUND_WHERE = { type: "ADMIN_ADJUST", description: { startsWith: RETURN_REFUND_TEXT } };

const TX_OPTIONS = { maxWait: 10000, timeout: 15000 };

class OrderStatusError extends Error {
  constructor(message, status = 400, extra = {}) {
    super(message);
    this.status = status;
    this.body = { error: message, ...extra };
  }
}

// Money and stock move at DELIVERED (cashback) and CANCELLED (stock goes back to the shop), so those are one-way:
// DELIVERED may only become COMPLETED, and CANCELLED and COMPLETED are final.
// Before delivery the steps may move forward, skip or go back, so a wrong dropdown pick can be corrected.
function orderStatusChangeError(fromStatus, toStatus) {
  const from = String(fromStatus || "").toUpperCase();
  if (from === "COMPLETED") {
    return new OrderStatusError("This order is already marked COMPLETED and locked. Its status cannot be changed anymore.", 400, { isLocked: true });
  }
  if (from === toStatus) return null;
  const refuse = (message) => new OrderStatusError(message, 400, { code: "INVALID_STATUS_CHANGE" });
  if (from === "CANCELLED") {
    return refuse("This order is cancelled and its stock is back with the shop, so it cannot be reopened. Please place a new order.");
  }
  if (from === "DELIVERED" && toStatus !== "COMPLETED") {
    return refuse(toStatus === "CANCELLED"
      ? "A delivered order cannot be cancelled. For material sent back, please use the DR Return Desk."
      : "A delivered order cannot be moved back. After DELIVERED, only COMPLETED is allowed.");
  }
  return null;
}

function customerCancelError(status) {
  const from = String(status || "").toUpperCase();
  if (from === "CANCELLED" || CUSTOMER_CANCEL_STATUSES.includes(from)) return null;
  return new OrderStatusError(
    from === "DELIVERED" || from === "COMPLETED"
      ? "This order has been delivered, so it can't be cancelled. Please call BuildCity for a return."
      : "This order is already on its way, so it can't be cancelled here. Please call BuildCity for help.",
    400,
    { code: "INVALID_STATUS_CHANGE" }
  );
}

// Puts the reserved quantity back on the exact listing
async function restoreStock(tx, items) {
  const perListing = new Map();
  for (const item of items) {
    // Loose material was never taken out of stock (docs/rules.md 7.6)
    if (isLoose(item.sellUnit)) continue;
    let listingId = item.vendorProductId;
    if (!listingId) {
      // Legacy orders created before vendorProductId was recorded
      const listing = await tx.vendorProduct.findFirst({
        where: { vendorId: item.vendorId, name: { equals: item.productName, mode: "insensitive" } },
        select: { id: true },
      });
      listingId = listing?.id;
    }
    if (listingId) perListing.set(listingId, (perListing.get(listingId) || 0) + (item.sizeMl ? tinLitres(item.sizeMl, item.quantity) : Number(item.quantity || 1)));
  }
  // Same listing order as checkout, so the two can't block each other
  for (const [id, qty] of [...perListing].sort(([a], [b]) => (a < b ? -1 : 1))) {
    await tx.vendorProduct.updateMany({ where: { id }, data: { stockQty: { increment: qty } } });
  }
}

const creditWallet = async (tx, { userId, amount, type, orderId, description }) => {
  await tx.user.update({ where: { id: userId }, data: { walletBalance: { increment: amount } } });
  await tx.walletTransaction.create({ data: { userId, amount, type, orderId, description } });
};

// Gives back the wallet money used on the order. Returns the amount.
async function refundWallet(tx, order) {
  const amount = Number(order.walletDiscount || 0);
  if (!(amount > 0)) return 0;
  if (await tx.walletTransaction.findFirst({ where: { orderId: order.id, type: ORDER_REFUND }, select: { id: true } })) return 0;
  await creditWallet(tx, {
    userId: order.customerId,
    amount,
    type: ORDER_REFUND,
    orderId: order.id,
    description: `Wallet money returned: order ${orderLabel(order)} cancelled`,
  });
  return amount;
}

// Cashback for the customer and commission for the person who referred them (docs/rules.md 2.1).
// Any failure here undoes the whole status change, so a delivered order never goes without its cashback.
async function creditDeliveryRewards(tx, order, settings) {
  const deliveryFee = Number(order.deliveryFee || 0);
  // Net materials amount: delivery charge is subtracted, wallet discount (BuildCity Due) is already subtracted from totalAmount
  const eligible = Math.max(0, Math.round((Number(order.totalAmount || 0) - deliveryFee) * 100) / 100);

  // Raw items subtotal, to check the minimum qualifying cart
  const itemsSubtotal = order.items.length > 0
    ? order.items.reduce((sum, it) => sum + (Number(it.totalPrice) || 0), 0)
    : Number(order.totalAmount || 0) + Number(order.walletDiscount || 0) + Number(order.discountAmount || 0) - deliveryFee;
  const minimum = Number(settings.minOrderForCashback || 0);
  if (eligible <= 0 || (itemsSubtotal < minimum && eligible < minimum)) return;

  const alreadyPaid = (type) => tx.walletTransaction.findFirst({ where: { orderId: order.id, type }, select: { id: true } });
  const share = (percent, cap) => {
    const raw = (eligible * percent) / 100;
    return cap > 0 ? Math.min(cap, raw) : raw;
  };

  if (settings.cashbackEnabled && !(await alreadyPaid("ORDER_CASHBACK"))) {
    const percentage = settings.cashbackType === "PERCENTAGE" || !settings.cashbackType;
    const cashback = Math.round(percentage
      ? share(Number(settings.cashbackValue || 0), Number(settings.maxCashbackCap || 0))
      : Number(settings.cashbackValue || 0));
    if (cashback > 0) {
      await creditWallet(tx, {
        userId: order.customerId,
        amount: cashback,
        type: "ORDER_CASHBACK",
        orderId: order.id,
        description: `Order ${orderLabel(order)} par ${settings.cashbackValue}% Cashback (Net Materials: ₹${eligible.toLocaleString("en-IN")})`,
      });
      await tx.order.update({ where: { id: order.id }, data: { cashbackEarned: cashback } });
    }
  }

  // Lifetime commission on every qualifying delivered order
  if (settings.referralEnabled && !(await alreadyPaid("REFERRAL_BONUS"))) {
    const customer = await tx.user.findUnique({ where: { id: order.customerId }, select: { name: true, phone: true, referredBy: true } });
    // The person who referred them may have deleted their account since: then there is nobody to pay
    const referrer = customer?.referredBy
      ? await tx.user.findUnique({ where: { id: customer.referredBy }, select: { id: true } })
      : null;
    if (referrer) {
      const percentage = settings.referralRewardType === "PERCENTAGE" || !settings.referralRewardType;
      const reward = Math.round((percentage
        ? share(Number(settings.referrerReward), Number(settings.maxReferralRewardCap || 0))
        : Number(settings.referrerReward)) * 100) / 100;
      if (reward > 0) {
        await creditWallet(tx, {
          userId: referrer.id,
          amount: reward,
          type: "REFERRAL_BONUS",
          orderId: order.id,
          description: `Referral commission (${settings.referrerReward}% of net materials ₹${eligible.toLocaleString("en-IN")}) for order by ${customer.name || customer.phone}`,
        });
      }
    }
  }
}

const isDeliveredStatus = (status) => status === "DELIVERED" || status === "COMPLETED";

// Moves an order to `toStatus`. byCustomer applies the customer's own, narrower cancel rule.
// Who may touch this order is checked by the caller. Returns { order, changed, walletReturned }.
async function changeOrderStatus(prisma, { orderId, toStatus, byCustomer = false, settings, include }) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "orders" WHERE id = ${orderId} FOR UPDATE`;
    const before = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!before) throw new OrderStatusError("Order not found", 404);

    const refused = byCustomer ? customerCancelError(before.status) : orderStatusChangeError(before.status, toStatus);
    if (refused) throw refused;

    const changed = before.status !== toStatus;
    let walletReturned = 0;
    if (changed) {
      await tx.order.update({ where: { id: orderId }, data: { status: toStatus } });
      if (toStatus === "CANCELLED") {
        await restoreStock(tx, before.items);
        walletReturned = await refundWallet(tx, before);
      } else if (isDeliveredStatus(toStatus) && !isDeliveredStatus(before.status)) {
        await creditDeliveryRewards(tx, before, settings);
      }
    }
    return { order: await tx.order.findUnique({ where: { id: orderId }, include }), changed, walletReturned };
  }, TX_OPTIONS);
}

// Adds walletReturned (wallet money given back by a cancel or a return) to each order, from the wallet ledger.
async function withWalletReturned(prisma, orders) {
  const ids = orders.filter((o) => o.status === "CANCELLED" || o.returns?.length > 0).map((o) => o.id);
  if (ids.length === 0) return orders;
  const rows = await prisma.walletTransaction.groupBy({
    by: ["orderId"],
    where: { orderId: { in: ids }, OR: [{ type: ORDER_REFUND }, RETURN_REFUND_WHERE] },
    _sum: { amount: true },
  });
  const returned = new Map(rows.map((r) => [r.orderId, Number(r._sum.amount || 0)]));
  return orders.map((o) => (returned.has(o.id) ? { ...o, walletReturned: returned.get(o.id) } : o));
}

module.exports = {
  ORDER_STATUSES,
  CUSTOMER_CANCEL_STATUSES,
  RETURN_REFUND_TEXT,
  RETURN_REFUND_WHERE,
  OrderStatusError,
  changeOrderStatus,
  withWalletReturned,
};
