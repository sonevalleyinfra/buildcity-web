import { useEffect, useState } from "react";
import { AlertIcon, ChevronRightIcon } from "./ui/Icons";
import { formatShortId } from "../utils/formatId";
import { WAITING_MINUTES, waitingOrders } from "../utils/orderActions";

// DR and admin: orders no shop has accepted yet. The count goes up by itself while the page is open.
export default function WaitingOrdersNotice({ orders, onOpen }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  const waiting = waitingOrders(orders, now);
  if (waiting.length === 0) return null;
  const shown = waiting.slice(0, 3).map((o) => {
    const shop = o.items?.find((it) => it.vendorName || it.vendor?.shopName);
    const name = shop?.vendorName || shop?.vendor?.shopName;
    return `${formatShortId(o.id, "ORD")}${name ? ` (${name})` : ""}`;
  });
  const Tag = onOpen ? "button" : "div";

  return (
    <Tag
      {...(onOpen ? { type: "button", onClick: onOpen } : { role: "status" })}
      className={`flex w-full items-center gap-3 rounded-2xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-left ${onOpen ? "transition-colors hover:bg-amber-100/80 cursor-pointer" : ""}`}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-400 text-navy-950">
        <AlertIcon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-amber-950">
          {waiting.length} {waiting.length === 1 ? "order has" : "orders have"} been waiting more than {WAITING_MINUTES} minutes
        </span>
        <span className="block break-words text-xs text-amber-900">
          Please call the shop: {shown.join(", ")}
          {waiting.length > shown.length && ` and ${waiting.length - shown.length} more`}
        </span>
      </span>
      {onOpen && <ChevronRightIcon className="h-4 w-4 shrink-0 text-amber-700" />}
    </Tag>
  );
}
