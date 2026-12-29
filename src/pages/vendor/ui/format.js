import { rupees } from "../../../utils/priceDisplay.js";

export const cx = (...classes) => classes.filter(Boolean).join(" ");

export const inr = (value) => `₹${rupees(value)}`;

// Order lifecycle: one colour per status, used by badges, filter dots and the status select.
// Pending is coral #FF5533 ("needs you").
export const ORDER_STATUS = {
  PENDING: {
    label: "Pending",
    tone: "bg-coral-50 text-coral-700 ring-coral-500/25",
    dot: "bg-coral-500",
    text: "text-coral-700",
    select: "bg-coral-50/70 text-coral-700 ring-coral-200 hover:bg-coral-50",
  },
  PROCESSING: {
    label: "Processing",
    tone: "bg-sky-50 text-sky-700 ring-sky-600/20",
    dot: "bg-sky-500",
    text: "text-sky-800",
    select: "bg-sky-50/70 text-sky-800 ring-sky-200 hover:bg-sky-50",
  },
  OUT_FOR_DELIVERY: {
    label: "Out for delivery",
    tone: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
    dot: "bg-indigo-500",
    text: "text-indigo-800",
    select: "bg-indigo-50/70 text-indigo-800 ring-indigo-200 hover:bg-indigo-50",
  },
  DELIVERED: {
    label: "Delivered",
    tone: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    dot: "bg-emerald-500",
    text: "text-emerald-800",
    select: "bg-emerald-50/70 text-emerald-800 ring-emerald-200 hover:bg-emerald-50",
  },
  COMPLETED: {
    label: "Completed",
    tone: "bg-teal-50 text-teal-800 ring-teal-600/20",
    dot: "bg-teal-600",
    text: "text-teal-800",
    select: "bg-teal-50/70 text-teal-800 ring-teal-200",
  },
  CANCELLED: {
    label: "Cancelled",
    tone: "bg-rose-50 text-rose-600 ring-rose-600/15",
    dot: "bg-rose-400",
    text: "text-rose-700",
    select: "bg-rose-50/60 text-rose-700 ring-rose-200 hover:bg-rose-50",
  },
};

// Avatars are neutral, so colour on a row always means its status
export const avatarTone = () => "bg-slate-100 text-slate-700";
