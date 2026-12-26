import { orderQtyText } from "./tmtCart.js";

// When a customer may cancel: until dispatch. Same list as CUSTOMER_CANCEL_STATUSES in server/src/orderStatus.js
const CUSTOMER_CANCEL_STATUSES = ["PENDING", "CONFIRMED", "PROCESSING"];
export const canCustomerCancel = (status) => CUSTOMER_CANCEL_STATUSES.includes(String(status || "PENDING").toUpperCase());

// What showConfirm asks before a status that can't be undone (shop, DR and admin screens); null = no question
export function statusConfirm(status) {
  switch (String(status || "").toUpperCase()) {
    case "CANCELLED":
      return {
        title: "Cancel this order?",
        message: "The customer will be told and the stock goes back to the shop. This can't be undone.",
        type: "warning",
        confirmText: "Cancel order",
        cancelText: "Keep order",
      };
    case "DELIVERED":
      return {
        title: "Mark as delivered?",
        message: "Only do this once the customer has the goods and has paid. This can't be undone.",
        type: "warning",
        confirmText: "Mark delivered",
        cancelText: "Not yet",
      };
    case "COMPLETED":
      return {
        title: "Mark as completed?",
        message: "The order will be closed. This can't be undone.",
        type: "warning",
        confirmText: "Mark completed",
        cancelText: "Not yet",
      };
    default:
      return null;
  }
}

// Orders no shop has accepted for this long need a phone call
export const WAITING_MINUTES = 30;
export function waitingOrders(orders, now = Date.now()) {
  return (orders || [])
    .filter((o) => {
      const placed = new Date(o.createdAt || o.date || NaN).getTime();
      return String(o.status || "PENDING").toUpperCase() === "PENDING" && now - placed > WAITING_MINUTES * 60000;
    })
    .sort((a, b) => new Date(a.createdAt || a.date) - new Date(b.createdAt || b.date));
}

// "200 kg TMT Bar" / "2 × Cement"
export const returnedItemText = (it) => `${orderQtyText(it, `${it.quantity} ×`)} ${it.productName}`;
