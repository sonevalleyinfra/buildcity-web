import { nextStatuses, nextStep } from "../../../components/orders/orderList";
import { Bill, CallButton, DeliveryAddress, ItemRows, ReturnNotes } from "../../../components/orders/OrderParts";
import { formatOrderNumber } from "../../../utils/formatId";
import { WAITING_MINUTES } from "../../../utils/orderActions";
import { getOrderView } from "../orderView";
import { cx, inr, ORDER_STATUS } from "../ui/format";
import { ChevronDownIcon } from "../ui/icons";
import { Button, Spinner, StatusBadge } from "../ui/primitives";
import { ordinal } from "../ui/time";

/** The status as a small menu, for the steps that are not the usual next one: back to an earlier one, or cancelling */
function StatusMenu({ status, isSaving, onPick }) {
  // COMPLETED is the district rep's to set
  const choices = nextStatuses(status).filter((key) => key !== "COMPLETED");
  if (choices.length < 2) return <StatusBadge status={status} />;
  const look = ORDER_STATUS[status] || ORDER_STATUS.PENDING;
  return (
    <span className={cx("relative inline-flex items-center", look.text)}>
      <span className={cx("pointer-events-none absolute left-3 h-2 w-2 rounded-full", look.dot)} aria-hidden="true" />
      <select
        aria-label="Order status" value={status} disabled={isSaving} onChange={(e) => onPick(e.target.value)}
        className={cx("h-9 cursor-pointer appearance-none rounded-full pl-6.5 pr-8 field-sizing-content text-[13px] font-semibold outline-none ring-1 ring-inset transition-colors focus-visible:ring-2 disabled:cursor-wait", look.select)}
      >
        {choices.map((key) => <option key={key} value={key}>{ORDER_STATUS[key]?.label || key}</option>)}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute right-2.5 h-4 w-4 opacity-70" />
    </span>
  );
}

/**
 * One order as the shop works on it: who and where, what to load, what to collect, and the next step as the one big
 * button. visits: how many orders of this customer the shop has. savingAs: the status being saved for it; isBusy: some
 * order is being saved, so no other can be changed for that moment.
 */
export default function OrderCard({ order, now, districtName, visits, isHighlighted, savingAs, isBusy, onStatus }) {
  const view = getOrderView(order, districtName, now);
  const { party, status } = view;
  const step = nextStep(status);
  const isLate = status === "PENDING" && view.ageMinutes > WAITING_MINUTES;
  const isPaid = ["DELIVERED", "COMPLETED"].includes(status);

  return (
    <article
      id={`vendor-order-${order.id}`} data-order-id={order.id} aria-label={`Order ${formatOrderNumber(order)}`}
      className={cx("flex h-full flex-col rounded-2xl border bg-white transition-[border-color,box-shadow] duration-300", isHighlighted ? "border-brand-500 ring-2 ring-brand-500/25 vd-locate" : "border-slate-200")}
    >
      <header className="flex items-start justify-between gap-3 px-4 pt-4 sm:px-5">
        <div className="min-w-0">
          <h2 className="break-words text-[17px] font-semibold leading-snug text-navy-950">{party.name}</h2>
          <p className="mt-0.5 text-[13px] leading-snug text-slate-600">
            <span className="font-medium tabular-nums text-slate-800">{formatOrderNumber(order)}</span>, <span title={view.time.full}>{view.time.short}</span>
          </p>
          {visits > 1 && <p className="mt-0.5 text-[13px] text-slate-600">{ordinal(visits)} order with you</p>}
        </div>
        <div className="shrink-0 text-right">
          <p className="mb-1.5 text-lg font-semibold leading-tight tabular-nums text-navy-950">{inr(view.grandTotal)}</p>
          <StatusMenu status={status} isSaving={isBusy} onPick={(next) => onStatus(order, next)} />
        </div>
      </header>

      <div className="flex-1 px-4 pt-3 sm:px-5">
        <DeliveryAddress party={party} />
        <div className="my-3 border-y border-slate-100 py-3">
          <ItemRows items={view.items} />
          {view.splitOf > 0 && <p className="mt-2 text-[13px] text-slate-600">The rest of this customer&apos;s order comes from other shops.</p>}
        </div>
        <Bill view={view} total={!view.payment.collect ? "Paid online" : isPaid ? "Collected in cash" : status === "CANCELLED" ? "Total" : "Collect in cash"} />
        <ReturnNotes returns={view.returns} />
        {isLate && <p className="mt-3 text-[13px] font-medium text-amber-800">Waiting for {view.age}. Accept it, or call the customer.</p>}
      </div>

      {(party.phone || step) && (
        <footer className="mt-4 flex gap-2 px-4 pb-4 sm:px-5">
          <CallButton party={party} />
          {step && (
            <Button variant={status === "PENDING" ? "primary" : "dark"} disabled={isBusy} onClick={() => onStatus(order, step.status)} className="min-w-0 flex-1 text-[15px]">
              {savingAs ? <><Spinner /> {ORDER_STATUS[savingAs]?.label}</> : step.label}
            </Button>
          )}
        </footer>
      )}
    </article>
  );
}
