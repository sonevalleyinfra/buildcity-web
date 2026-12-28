// What a customer reads for an order's status, and how far along it is
import { dayText, indiaDay } from "./indiaDay.js";

export const ORDER_STEPS = ["Placed", "Confirmed", "Out for delivery", "Delivered"];

const STAGES = {
  waiting: { step: 0, label: "Waiting for the shop", title: "Waiting for the shop to confirm", dot: "bg-brand-500" },
  preparing: { step: 1, label: "Being prepared", title: "The shop is getting it ready", dot: "bg-navy-950" },
  onTheWay: { step: 2, label: "Out for delivery", title: "On its way to your site", dot: "bg-navy-950" },
  delivered: { step: 3, label: "Delivered", title: "Delivered", dot: "bg-emerald-600" },
  cancelled: { step: -1, label: "Cancelled", title: "This order was cancelled", dot: "bg-slate-400" },
};
const STAGE_OF = {
  PENDING: "waiting",
  CONFIRMED: "preparing",
  PROCESSING: "preparing",
  SHIPPED: "onTheWay",
  OUT_FOR_DELIVERY: "onTheWay",
  DELIVERED: "delivered",
  COMPLETED: "delivered",
  CANCELLED: "cancelled",
};

/** { key, step, label, title, dot } of an order: label is short, for a list; title is what the order's own page says */
export function orderStage(order) {
  const key = STAGE_OF[String(order?.status || "PENDING").toUpperCase()] || "waiting";
  return { key, ...STAGES[key] };
}

const FILTERS = [
  ["all", "All", () => true],
  ["active", "In progress", (key) => key !== "delivered" && key !== "cancelled"],
  ["delivered", "Delivered", (key) => key === "delivered"],
  ["cancelled", "Cancelled", (key) => key === "cancelled"],
];

/** The filters that would show something: [{ value, label, orders }]. "All" is always there. */
export const orderFilters = (orders) =>
  FILTERS.map(([value, label, fits]) => ({ value, label, orders: orders.filter((o) => fits(orderStage(o).key)) })).filter((f) => f.value === "all" || f.orders.length > 0);

const dayName = (day, now) => {
  if (day === indiaDay(0, now)) return "Today";
  if (day === indiaDay(-1, now)) return "Yesterday";
  return dayText(day);
};

/** Orders of one day together, in the order they come: [{ day: "Today", orders }] */
export function ordersByDay(orders, now = Date.now()) {
  const groups = [];
  for (const order of orders) {
    const at = new Date(order.date || order.createdAt || NaN).getTime();
    const day = Number.isNaN(at) ? "Earlier" : dayName(indiaDay(0, at), now);
    const last = groups[groups.length - 1];
    if (last?.day === day) last.orders.push(order);
    else groups.push({ day, orders: [order] });
  }
  return groups;
}
