// The one short order number people read out on a call: the last 4 characters of the order's id.
// Must match formatShortId(order.id) in src/utils/formatId.js.
const orderCode = (orderId) => String(orderId || "").replace(/-/g, "").slice(-4).toUpperCase() || "0000";
const shortOrderId = (orderId) => `#ORD-*${orderCode(orderId)}`;

module.exports = { orderCode, shortOrderId };
