// What the shop, the district rep and the admin read about a customer's order
import { ORDER_STATUS } from "../../pages/vendor/ui/format.js";
import { getOrderView } from "../../pages/vendor/orderView.js";
import { matchesOrderNumber } from "../../utils/formatId.js";

const MOVES = ["PENDING", "PROCESSING", "OUT_FOR_DELIVERY", "DELIVERED", "COMPLETED", "CANCELLED"];
const FINAL = ["COMPLETED", "CANCELLED"];
const CLOSED = ["DELIVERED", ...FINAL];

export const statusOf = (order) => String(order.status || "PENDING").toUpperCase();
export const isOpenOrder = (order) => !CLOSED.includes(statusOf(order));

/** The statuses an order can have next, its own first in line: the same rules as orderStatusChangeError on the server */
export function nextStatuses(status) {
  if (FINAL.includes(status)) return [];
  if (status === "DELIVERED") return ["DELIVERED", "COMPLETED"];
  return MOVES.includes(status) ? MOVES : [status, ...MOVES];
}

const NEXT_STEPS = {
  PENDING: { status: "PROCESSING", label: "Accept order", done: "accepted" },
  CONFIRMED: { status: "PROCESSING", label: "Start preparing", done: "being prepared" },
  PROCESSING: { status: "OUT_FOR_DELIVERY", label: "Send out for delivery", done: "out for delivery" },
  SHIPPED: { status: "OUT_FOR_DELIVERY", label: "Send out for delivery", done: "out for delivery" },
  OUT_FOR_DELIVERY: { status: "DELIVERED", label: "Mark delivered", done: "delivered" },
};
/** What the shop does next with an order: { status, label, done }, undefined once there is nothing left to do */
export const nextStep = (status) => NEXT_STEPS[status];

const only = (key) => ({ key, label: ORDER_STATUS[key].label, dot: ORDER_STATUS[key].dot, statuses: [key] });
const OPEN = { key: "OPEN", label: "Open" };
export const STAFF_FILTERS = [OPEN, ...MOVES.map(only)];
/** For the shop an order is done once it is delivered; that the district rep closes it later changes nothing */
export const SHOP_FILTERS = [OPEN, only("PENDING"), only("PROCESSING"), only("OUT_FOR_DELIVERY"), { ...only("DELIVERED"), statuses: ["DELIVERED", "COMPLETED"] }, only("CANCELLED")];

const isIn = ({ statuses }) => (order) => (statuses ? statuses.includes(statusOf(order)) : isOpenOrder(order));

/**
 * How many orders a filter holds. Every open order is loaded, so those are counted from the list; older closed ones come
 * page by page, so their number comes from the server's summary.
 */
export function countOf(orders, summary, filter) {
  const isClosed = filter.statuses?.every((status) => CLOSED.includes(status));
  if (isClosed && summary?.byStatus) return filter.statuses.reduce((sum, status) => sum + Number(summary.byStatus[status] || 0), 0);
  return orders.filter(isIn(filter)).length;
}

/** The orders to show. What is open comes in the order of the work: not accepted yet first, then the next steps. */
export function ordersToShow(orders, filter, search) {
  const query = search.trim().toLowerCase();
  const found = (order) => {
    if (!query) return true;
    const { party, items } = getOrderView(order);
    const texts = [party.name, party.phone, order.customer?.name, order.customer?.phone, party.street, party.city, ...items.map((it) => `${it.name} ${it.colour || ""}`), ...(order.items || []).map(shopOf).map((s) => s.name)];
    return String(order.id).toLowerCase().includes(query) || matchesOrderNumber(order, search) || texts.some((t) => String(t || "").toLowerCase().includes(query));
  };
  const placed = (order) => new Date(order.createdAt || order.date || 0).getTime();
  const step = (order) => (filter.statuses ? 0 : ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "OUT_FOR_DELIVERY"].indexOf(statusOf(order)));
  return orders.filter(isIn(filter)).filter(found).sort((a, b) => step(a) - step(b) || placed(b) - placed(a));
}

/** The shop an item comes from: { name, phone }, name "" when it isn't known */
export const shopOf = (item) => ({ name: item.vendorName || item.vendor?.shopName || "", phone: item.vendor?.phone || "" });

/** The items of an order by shop: [{ name, phone, items }], items as getOrderView gives them */
export function itemsByShop(order, items) {
  const shops = new Map();
  (order.items || []).forEach((raw, i) => {
    const shop = shopOf(raw);
    if (!shops.has(shop.name)) shops.set(shop.name, { ...shop, items: [] });
    shops.get(shop.name).items.push(items[i]);
  });
  return [...shops.values()];
}

const countStatuses = (orders) => orders.reduce((all, order) => ({ ...all, [statusOf(order)]: (all[statusOf(order)] || 0) + 1 }), {});

/**
 * How the sales stand: { total, delivered, revenue, byStatus }, revenue from delivered orders only. From the server's
 * summary, because only the newest orders and the open ones are loaded; from those until the summary is there.
 */
export function salesOf(summary, orders) {
  if (summary?.revenueBasis === "delivered_orders_total") {
    return { total: summary.totalOrders, delivered: summary.deliveredOrders, revenue: Number(summary.totalRevenue || 0), byStatus: summary.byStatus || {} };
  }
  const delivered = orders.filter((order) => ["DELIVERED", "COMPLETED"].includes(statusOf(order)));
  return { total: orders.length, delivered: delivered.length, revenue: delivered.reduce((sum, order) => sum + Number(order.totalAmount || order.total || 0), 0), byStatus: countStatuses(orders) };
}
