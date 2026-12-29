import { useState } from "react";
import { getOrderView } from "../../pages/vendor/orderView";
import { cx, inr, ORDER_STATUS } from "../../pages/vendor/ui/format";
import { ChevronDownIcon, StoreIcon } from "../../pages/vendor/ui/icons";
import { Spinner, StatusBadge } from "../../pages/vendor/ui/primitives";
import { shortDateTime } from "../../pages/vendor/ui/time";
import { useAlert } from "../../context/AlertContext";
import { formatOrderNumber } from "../../utils/formatId";
import { statusConfirm, WAITING_MINUTES } from "../../utils/orderActions";
import useNow from "../../utils/useNow";
import WaitingOrdersNotice from "../WaitingOrdersNotice";
import OrderList from "./OrderList.jsx";
import { itemsByShop, nextStatuses, STAFF_FILTERS } from "./orderList";
import { Bill, CallButton, DeliveryAddress, ItemRows, telLink } from "./OrderParts";

function Shop({ name, phone, items }) {
  return (
    <div className="py-3">
      <div className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-slate-800">
        <StoreIcon className="h-4 w-4 shrink-0 text-slate-500" />
        <span className="min-w-0 truncate">{name || "Shop not recorded"}</span>
        {phone && <a href={telLink(phone)} aria-label={`Call ${name}`} className="-my-2.5 ml-auto flex min-h-10 shrink-0 items-center pl-3 font-semibold text-brand-700 hover:underline">Call shop</a>}
      </div>
      <ItemRows items={items} />
    </div>
  );
}

function StatusPicker({ number, status, isSaving, onPick }) {
  const choices = nextStatuses(status);
  const look = (ORDER_STATUS[status] || ORDER_STATUS.PENDING).select;
  if (choices.length === 0) return <p className="flex min-h-11 flex-1 items-center text-[13px] text-slate-600">This order is closed.</p>;
  return (
    <div className="relative min-w-0 flex-1">
      <select
        aria-label={`Status of ${number}`} value={status} disabled={isSaving} onChange={(e) => onPick(e.target.value)}
        className={cx("h-11 w-full cursor-pointer appearance-none truncate rounded-xl pl-3.5 pr-9 text-[15px] font-semibold outline-none ring-1 ring-inset transition-colors focus-visible:ring-2 disabled:cursor-wait disabled:opacity-70", look)}
      >
        {choices.map((key) => <option key={key} value={key}>{ORDER_STATUS[key]?.label || key}</option>)}
      </select>
      {isSaving ? <Spinner className="absolute right-3 top-3.5 h-4 w-4" /> : <ChevronDownIcon className="pointer-events-none absolute right-3 top-3.5 h-4 w-4 opacity-60" />}
    </div>
  );
}

function OrderCard({ order, now, showDistrict, isSaving, onPick }) {
  const view = getOrderView(order, "", now);
  const { party, status } = view;
  const number = formatOrderNumber(order);
  const isLate = status === "PENDING" && view.ageMinutes > WAITING_MINUTES;
  const buyer = order.customer?.name && order.customer.name.trim() !== party.name ? order.customer : null;

  return (
    <article data-testid="staff-order" aria-label={`Order ${number}`} className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white">
      <header className="flex items-start justify-between gap-3 px-4 pt-4 sm:px-5">
        <div className="min-w-0">
          <h2 className="break-words text-[17px] font-semibold leading-snug text-navy-950">{party.name}</h2>
          <p className="mt-0.5 text-[13px] leading-snug text-slate-600"><span className="font-medium tabular-nums text-slate-800">{number}</span>, {shortDateTime(order.createdAt || order.date)}</p>
          {buyer && <p className="mt-0.5 text-[13px] text-slate-600">Ordered by {buyer.name}{buyer.phone && buyer.phone !== party.phone && <>, <a href={telLink(buyer.phone)} className="font-medium tabular-nums text-brand-700 hover:underline">{buyer.phone}</a></>}</p>}
        </div>
        <div className="shrink-0 text-right">
          <p className="mb-1 text-lg font-semibold leading-tight tabular-nums text-navy-950">{inr(view.grandTotal)}</p>
          <StatusBadge status={status} />
        </div>
      </header>

      <div className="flex-1 px-4 pt-3 sm:px-5">
        <DeliveryAddress party={party} note={showDistrict && order.regionName && order.regionName !== party.city ? ` (${order.regionName})` : ""} />
        <div className="my-3 divide-y divide-slate-100 border-y border-slate-100">
          {itemsByShop(order, view.items).map((shop) => <Shop key={shop.name} {...shop} />)}
        </div>
        <Bill view={view} total={view.payment.label} />
        {isLate && <p className="mt-3 text-[13px] font-medium text-amber-800">The shop hasn&apos;t accepted this for {view.age}. Please call it.</p>}
      </div>

      <footer className="mt-4 flex gap-2 px-4 pb-4 sm:px-5">
        <CallButton party={party} />
        <StatusPicker number={number} status={status} isSaving={isSaving} onPick={(next) => onPick(order, next)} />
      </footer>
    </article>
  );
}

/**
 * Customers' orders for the people who look after them, the district rep and the admin. onStatus(order, status) saves, and
 * may throw an Error to show; say(text) shows what was done. The other properties are those of OrderList.
 */
export default function StaffOrders({ showDistrict, onStatus, say, ...list }) {
  const { showAlert, showConfirm } = useAlert();
  const [search, setSearch] = useState("");
  const [savingId, setSavingId] = useState(null);
  const now = useNow();

  const save = async (order, status) => {
    setSavingId(order.id);
    try {
      await onStatus(order, status);
      say(`${formatOrderNumber(order)}: ${ORDER_STATUS[status].label.toLowerCase()}. The customer is told.`);
    } catch (err) {
      showAlert({ title: "Couldn't update status", message: err.message || "Please try again.", type: "warning" });
    } finally {
      setSavingId(null);
    }
  };
  const pick = (order, status) => {
    const question = statusConfirm(status);
    if (question) showConfirm({ ...question, onConfirm: () => save(order, status) });
    else save(order, status);
  };

  return (
    <OrderList
      {...list} filters={STAFF_FILTERS} search={search} onSearch={setSearch} searchHint="Search order, name, phone or shop"
      notice={<WaitingOrdersNotice orders={list.orders} onOpen={list.filter === "PENDING" ? undefined : () => list.onFilter("PENDING")} />}
      renderOrder={(order) => <OrderCard key={order.id} order={order} now={now} showDistrict={showDistrict} isSaving={savingId === order.id} onPick={pick} />}
    />
  );
}
