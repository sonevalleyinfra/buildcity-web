// The parts of the first screen of the admin and of a shop: what waits, how it stands, the latest orders
import { formatOrderNumber } from "../../utils/formatId";
import { getOrderParty } from "../../pages/vendor/orderView";
import { inr } from "../../pages/vendor/ui/format";
import { InboxIcon } from "../../pages/vendor/ui/icons";
import { Card, EmptyState, StatusBadge } from "../../pages/vendor/ui/primitives";
import { shortDateTime } from "../../pages/vendor/ui/time";
import { BadgeCheckIcon, ChevronRightIcon } from "../ui/Icons";

const greeting = (hour) => (hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");
export const countText = (n) => Number(n || 0).toLocaleString("en-IN");

export function Greeting({ name }) {
  const now = new Date();
  return (
    <header>
      <h1 className="text-xl font-semibold tracking-tight text-navy-950 md:text-2xl">{greeting(now.getHours())}{name ? `, ${name}` : ""}</h1>
      <p className="mt-0.5 text-sm text-slate-600">{now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
    </header>
  );
}

export const CardTitle = ({ children }) => <h2 className="px-4 pt-4 text-base font-semibold text-navy-950 sm:px-5">{children}</h2>;

/** A line that leads to another screen, with a number on the right; waiting: the number comes first, as something to do */
export function LinkRow({ label, value, waiting, onClick }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left text-[15px] text-slate-800 transition-colors hover:bg-cement-50 sm:px-5">
        {waiting && <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 px-2 text-sm font-semibold tabular-nums text-amber-900">{countText(value)}</span>}
        <span className="min-w-0 flex-1">{label}</span>
        {!waiting && <span className="font-semibold tabular-nums text-navy-950">{typeof value === "number" ? countText(value) : value}</span>}
        <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-400" />
      </button>
    </li>
  );
}

/** rows: [{ label, value, onClick }] */
export function LinkRows({ title, rows }) {
  return (
    <Card className="overflow-hidden">
      <CardTitle>{title}</CardTitle>
      <ul className="mt-2 divide-y divide-slate-100 pb-1">{rows.map((row) => <LinkRow key={row.label} {...row} />)}</ul>
    </Card>
  );
}

/** What needs a decision. todo: [{ label, count, onClick }]; those with a count of 0 are left out */
export function WaitingForYou({ todo, isLoading }) {
  const waiting = todo.filter((t) => t.count > 0);
  return (
    <Card className="overflow-hidden">
      <CardTitle>Waiting for you</CardTitle>
      {waiting.length > 0 ? (
        <ul className="mt-2 divide-y divide-slate-100 pb-1">{waiting.map((t) => <LinkRow key={t.label} waiting label={t.label} value={t.count} onClick={t.onClick} />)}</ul>
      ) : isLoading ? (
        <div className="vd-skeleton m-4 h-12 rounded-xl sm:mx-5" aria-hidden="true" />
      ) : (
        <p className="flex items-center gap-2 px-4 pb-4 pt-2 text-[15px] text-slate-700 sm:px-5"><BadgeCheckIcon className="h-5 w-5 shrink-0 text-emerald-600" /> All done. Nothing waits for you.</p>
      )}
    </Card>
  );
}

/** onOpen(order) makes each order a button; without it they are only listed */
export function LatestOrders({ orders, isLoading, onAll, onOpen }) {
  const Tag = onOpen ? "button" : "div";
  return (
    <>
      <div className="flex items-baseline justify-between pr-2">
        <CardTitle>Latest orders</CardTitle>
        <button type="button" onClick={onAll} className="inline-flex min-h-11 cursor-pointer items-center gap-0.5 px-2 text-sm font-semibold text-brand-700 hover:underline">
          All orders <ChevronRightIcon className="h-4 w-4" />
        </button>
      </div>
      {orders.length > 0 ? (
        <ul className="divide-y divide-slate-100 pb-1">
          {orders.slice(0, 6).map((order) => (
            <li key={order.id}>
              <Tag {...(onOpen && { type: "button", onClick: () => onOpen(order) })} className={`flex w-full items-center gap-3 px-4 py-3 text-left sm:px-5 ${onOpen ? "cursor-pointer transition-colors hover:bg-cement-50" : ""}`}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium text-navy-950">{getOrderParty(order).name}</span>
                  <span className="block text-[13px] text-slate-600"><span className="tabular-nums">{formatOrderNumber(order)}</span>, {shortDateTime(order.createdAt || order.date)}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="mb-1 block text-[15px] font-semibold tabular-nums text-navy-950">{inr(order.totalAmount || order.total)}</span>
                  <StatusBadge status={order.status} />
                </span>
              </Tag>
            </li>
          ))}
        </ul>
      ) : isLoading ? (
        <div className="space-y-2 p-4 sm:px-5" aria-hidden="true">{[0, 1, 2].map((n) => <div key={n} className="vd-skeleton h-12 rounded-xl" />)}</div>
      ) : (
        <EmptyState icon={InboxIcon} title="No orders yet" description="The first order shows up here by itself." />
      )}
    </>
  );
}
