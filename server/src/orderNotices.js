// What the customer and the shop are told about an order: a row in the app's bell plus a push to their phone.
// A notice that fails is logged and never undoes or blocks the order change it is about.
const { orderCode, orderLabel } = require("./orderNumber");
const { formatQty } = require("./steelPricing");
const push = require("./pushService");

const rupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;
const itemText = (it) => `${it.sellUnit ? formatQty(it.sellUnit, it.quantity) : `${it.quantity} ×`} ${it.productName}`;

const saveNotice = (prisma, userId, title, message) =>
  prisma.notification.create({ data: { userId, title: `📦 ${title}`, message } })
    .catch((e) => console.warn("Order notice save note:", e.message));

// In the words of the customer's order page (src/utils/orderProgress.js)
const ACCEPTED = ["Order accepted", "is accepted. The shop is getting it ready."];
const ON_THE_WAY = ["Out for delivery", "is on its way to your site."];
const STATUS_TEXT = {
  PENDING: ["Waiting for the shop", "is waiting for the shop to accept it."],
  CONFIRMED: ACCEPTED,
  PROCESSING: ACCEPTED,
  SHIPPED: ON_THE_WAY,
  OUT_FOR_DELIVERY: ON_THE_WAY,
  DELIVERED: ["Order delivered", "has been delivered."],
  COMPLETED: ["Order complete", "is complete. Thank you for buying on BuildCity."],
  CANCELLED: ["Order cancelled", "was cancelled."],
};

async function tellCustomer(prisma, order, { status, title, message }) {
  await saveNotice(prisma, order.customerId, title, message);
  push.sendCustomerOrderStatusPushNotification({
    userId: order.customerId,
    phone: order.customer?.phone,
    orderId: order.id,
    orderNumber: orderCode(order),
    status,
    title: `📦 ${title}`,
    body: message,
  }).catch((e) => console.warn("Customer push send notice:", e.message));
}

// Every shop with items in the order (new orders have one; some old ones have several)
async function tellVendors(prisma, order, { type, title, messageFor }) {
  const vendors = await prisma.vendor.findMany({
    where: { id: { in: [...new Set(order.items.map((it) => it.vendorId))] } },
    select: { id: true, userId: true, phone: true },
  });
  for (const vendor of vendors) {
    const message = messageFor(vendor.id);
    if (!message) continue;
    await saveNotice(prisma, vendor.userId, title, message);
    push.sendVendorPush({ vendorId: vendor.id, phone: vendor.phone, orderId: order.id, orderNumber: order.orderNumber, type, title, body: message })
      .catch((e) => console.warn("Vendor push send notice:", e.message));
  }
}

async function noticeStatusChange(prisma, order, { walletReturned = 0, byCustomer = false } = {}) {
  try {
    const number = orderLabel(order);
    const [title, text] = STATUS_TEXT[order.status];
    const cashback = Number(order.cashbackEarned || 0);
    const money = walletReturned > 0 ? ` ${rupees(walletReturned)} is back in your BuildCity wallet.`
      : order.status === "DELIVERED" && cashback > 0 ? ` ${rupees(cashback)} cashback is in your BuildCity wallet.` : "";
    await tellCustomer(prisma, order, { status: order.status, title, message: `Your order ${number} ${text}${money}` });
    if (byCustomer && order.status === "CANCELLED") {
      await tellVendors(prisma, order, {
        type: "ORDER_CANCELLED",
        title: "Order cancelled by customer",
        messageFor: () => `Order ${number} was cancelled by the customer. Please don't deliver it. The stock is back in your shop.`,
      });
    }
  } catch (e) {
    console.warn("Order status notice note:", e.message);
  }
}

async function noticeReturn(prisma, order, { returnItems, netRefundCash, walletToCredit }) {
  try {
    const number = orderLabel(order);
    const list = (items) => items.map(itemText).join(", ");
    const money = [
      netRefundCash > 0 && `Cash refund: ${rupees(netRefundCash)}.`,
      walletToCredit > 0 && `${rupees(walletToCredit)} is back in your BuildCity wallet.`,
    ].filter(Boolean).join(" ");
    await tellCustomer(prisma, order, {
      status: order.status,
      title: "Return recorded for your order",
      message: `Order ${number}: ${list(returnItems)} returned. ${money}`.trim(),
    });
    await tellVendors(prisma, order, {
      type: "ORDER_RETURN",
      title: "Return recorded for an order",
      messageFor: (vendorId) => {
        const mine = returnItems.filter((it) => it.vendorId === vendorId);
        if (mine.length === 0) return null;
        const cash = mine.length === returnItems.length ? ` Cash refund to the customer: ${rupees(netRefundCash)}.` : "";
        return `Order ${number}: ${list(mine)} returned and added back to your stock.${cash}`;
      },
    });
  } catch (e) {
    console.warn("Order return notice note:", e.message);
  }
}

module.exports = { noticeStatusChange, noticeReturn };
