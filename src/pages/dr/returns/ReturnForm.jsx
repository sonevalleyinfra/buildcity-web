import { useAlert } from "../../../context/AlertContext";
import { formatOrderNumber } from "../../../utils/formatId";
import { formatQty, unitWord } from "../../../utils/steelPricing";
import { orderQtyText } from "../../../utils/tmtCart";
import { cx, inr } from "../../vendor/ui/format";
import { ChevronDownIcon, PhoneIcon } from "../../vendor/ui/icons";
import { Button, Card, Field, Spinner, StatusBadge } from "../../vendor/ui/primitives";
import { MinusIcon, PlusIcon } from "../../../components/ui/Icons";
import { REASONS } from "./useReturnDesk";

const H3 = "text-base font-semibold text-navy-950";
const units = (line, count) => (line.item.sellUnit ? formatQty(line.item.sellUnit, count) : `${count}`);

function Line({ label, children, strong, tone }) {
  return (
    <p className={cx("flex items-baseline justify-between gap-4 py-1 text-sm", strong ? "font-semibold text-navy-950" : tone === "good" ? "text-emerald-700" : "text-slate-700")}>
      <span className="min-w-0">{label}</span>
      <span className="shrink-0 tabular-nums">{children}</span>
    </p>
  );
}

function ReturnLine({ line, onUnits }) {
  const step = "flex h-11 w-11 cursor-pointer items-center justify-center text-navy-950 transition-colors hover:bg-cement-100 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent";
  const now = Number(line.text) || 0;
  return (
    <li className="py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="break-words text-[15px] font-medium leading-snug text-navy-950">{line.name}</p>
          <p className="mt-0.5 text-[13px] text-slate-600">
            Delivered: {orderQtyText(line.item, `${line.ordered}`)}, {inr(line.rate)} {line.item.sellUnit ? `per ${unitWord(line.item.sellUnit)}` : "each"}
            {line.before > 0 && <span className="font-medium text-amber-800">. {units(line, line.before)} came back earlier</span>}
          </p>
        </div>
        {line.back > 0 && <p className="shrink-0 text-[15px] font-semibold tabular-nums text-navy-950">{inr(line.value)}</p>}
      </div>
      {line.isUnloaded ? (
        <p className="mt-2 text-[13px] text-slate-600">Sand and gitti can&apos;t come back once they are unloaded.</p>
      ) : line.most === 0 ? (
        <p className="mt-2 text-[13px] text-slate-600">All of it has come back already.</p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className={cx("flex items-center rounded-xl bg-white ring-1 focus-within:ring-2", line.problem ? "ring-rose-500" : "ring-cement-200 focus-within:ring-brand-500")}>
            <button type="button" aria-label="One less" disabled={now <= 0} onClick={() => onUnits(String(Math.max(0, Math.ceil(now) - 1)))} className={cx(step, "rounded-l-xl")}><MinusIcon className="h-4 w-4" strokeWidth={2.2} /></button>
            <input
              type="text" inputMode="numeric" aria-label={`How many of ${line.name} came back`} aria-invalid={Boolean(line.problem)} value={line.text}
              onFocus={(e) => e.target.select()} onChange={(e) => onUnits(e.target.value.replace(/[^\d.]/g, "").slice(0, 7))} onBlur={() => line.text === "" && onUnits("0")}
              className="h-11 w-16 bg-transparent text-center text-base font-semibold tabular-nums text-navy-950 outline-none"
            />
            <button type="button" aria-label="One more" disabled={now >= line.most} onClick={() => onUnits(String(Math.min(line.most, Math.floor(now) + 1)))} className={cx(step, "rounded-r-xl")}><PlusIcon className="h-4 w-4" strokeWidth={2.2} /></button>
          </div>
          {now !== line.most && <Button variant="ghost" onClick={() => onUnits(String(line.most))}>All {units(line, line.most)}</Button>}
        </div>
      )}
      {line.problem && <p role="alert" className="mt-2 text-[13px] font-medium text-rose-700">{line.problem}</p>}
    </li>
  );
}

/** The order a return is for, and what the customer paid for it */
function OrderFacts({ order, sums, onChange }) {
  const name = order.customer?.name || order.address?.fullName || "Customer";
  const phone = order.customer?.phone || order.address?.phone;
  const address = [order.address?.street, order.address?.city].filter(Boolean).join(", ");
  return (
    <div className="border-b border-slate-100 pb-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-[17px] font-semibold leading-snug text-navy-950">{name}</h2>
        <StatusBadge status={order.status} />
      </div>
      <p className="mt-0.5 text-[13px] leading-snug text-slate-600"><span className="font-medium tabular-nums text-slate-800">{formatOrderNumber(order)}</span>{address && `, ${address}`}</p>
      <div className="mt-1 flex flex-wrap items-center gap-x-5">
        {phone && <a href={`tel:+91${String(phone).replace(/\D/g, "").slice(-10)}`} className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold tabular-nums text-brand-700 hover:underline"><PhoneIcon className="h-4 w-4" />{phone}</a>}
        <button type="button" onClick={onChange} className="min-h-10 cursor-pointer text-sm font-semibold text-slate-700 hover:underline">Another order</button>
      </div>
      <details className="group mt-2 rounded-xl bg-cement-50 px-3.5 open:pb-2">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm text-slate-700 [&::-webkit-details-marker]:hidden">
          Paid in cash on delivery
          <span className="flex items-center gap-2 font-semibold tabular-nums text-navy-950">{inr(sums.paidInCash)} <ChevronDownIcon className="h-4 w-4 text-slate-500 transition-transform group-open:rotate-180" /></span>
        </summary>
        <Line label="Material">{inr(sums.material)}</Line>
        <Line label="Delivery, not refunded">{sums.delivery > 0 ? inr(sums.delivery) : "Free"}</Line>
        {sums.walletPaid > 0 && <Line label="Paid from the wallet">−{inr(sums.walletPaid)}</Line>}
        {sums.coupon > 0 && <Line label="Coupon">−{inr(sums.coupon)}</Line>}
        {sums.cashbackLeft > 0 && <Line label="Cashback in the customer's wallet">{inr(sums.cashbackLeft)}</Line>}
      </details>
    </div>
  );
}

/** The refund line by line, in the order docs/rules.md 1.3 asks for */
function Refund({ sums, chargeFor }) {
  if (sums.returned <= 0) return <p className="mt-2 text-[15px] leading-relaxed text-slate-600">Set how much came back, and the refund is worked out here.</p>;
  return (
    <>
      <div className="mt-2">
        {sums.delivery > 0 && (
          <>
            <Line label="Returned material and delivery">{inr(sums.returned + sums.delivery)}</Line>
            <Line label="Delivery, not refunded">−{inr(sums.delivery)}</Line>
          </>
        )}
        <Line strong label="Returned material">{inr(sums.returned)}</Line>
        {sums.walletBack > 0 && <Line label="Paid from the wallet, goes back there">−{inr(sums.walletBack)}</Line>}
        {sums.couponPart > 0 && <Line label="Coupon discount">−{inr(sums.couponPart)}</Line>}
        {sums.cashbackKept > 0 && <Line label="Cashback, already in the wallet">−{inr(sums.cashbackKept)}</Line>}
        {sums.chargeTaken > 0 && <Line label={chargeFor.trim() || "Pick-up charge"}>−{inr(sums.chargeTaken)}</Line>}
      </div>
      <p className="mt-2 flex items-baseline justify-between gap-3 border-t-2 border-navy-950 pt-3">
        <span className="text-[15px] font-semibold text-navy-950">Cash for the customer</span>
        <span className="text-[26px] font-semibold leading-none tracking-tight tabular-nums text-navy-950">{inr(sums.cash)}</span>
      </p>
      {sums.inWallet > 0 && (
        <div className="mt-4 rounded-xl bg-cement-50 px-3.5 py-2.5">
          <Line label="Cashback already in the wallet">{inr(sums.cashbackKept)}</Line>
          <Line label="Added back to the wallet now" tone="good">+{inr(sums.walletBack)}</Line>
          <Line strong label="In the wallet from this order">{inr(sums.inWallet)}</Line>
        </div>
      )}
      <p className="mt-3 text-[13px] leading-snug tabular-nums text-slate-600">
        {inr(sums.cash)} cash{sums.chargeTaken > 0 && ` + ${inr(sums.chargeTaken)} charge`}{sums.inWallet > 0 && ` + ${inr(sums.inWallet)} wallet`}{sums.couponPart > 0 && ` + ${inr(sums.couponPart)} coupon`} = {inr(sums.returned)} of material
      </p>
    </>
  );
}

/** What came back from one order, and what the customer gets for it. desk: useReturnDesk() */
export default function ReturnForm({ desk }) {
  const { showConfirm } = useAlert();
  const { order, lines, sums, taken, problems, take } = desk;

  const ask = () => {
    const wallet = [
      sums.walletBack > 0 && `${inr(sums.walletBack)} goes back to the customer's wallet.`,
      sums.cashbackKept > 0 && `${inr(sums.cashbackKept)} cashback stays in their wallet and is taken off the cash.`,
    ].filter(Boolean);
    showConfirm({
      title: "Record this return?",
      message: `${lines.filter((l) => l.back > 0).map((l) => `${l.item.sellUnit ? units(l, l.back) : `${l.back} ×`} ${l.name}`).join("\n")}\n\nCash to give: ${inr(sums.cash)}\nWallet: ${wallet.join(" ") || "no change."}\n\nThis can't be undone.`,
      confirmText: "Record return",
      cancelText: "Go back",
      onConfirm: desk.save,
    });
  };

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card className="p-4 sm:p-5">
        <OrderFacts order={order} sums={sums} onChange={() => desk.choose(null)} />
        <h3 className={cx(H3, "mt-5")}>What came back?</h3>
        <ul className="divide-y divide-slate-100">{lines.map((line) => <ReturnLine key={line.key} line={line} onUnits={(text) => desk.setUnits(line.key, text)} />)}</ul>
        <Field label="Why?" value={taken.reason} onChange={(e) => take("reason", e.target.value)} className="mt-1">
          {REASONS.map((reason) => <option key={reason}>{reason}</option>)}
        </Field>
        <h3 className={cx(H3, "mt-6")}>Taken off the cash</h3>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Field
            label="Cashback" prefix="₹" inputMode="decimal" value={taken.cashback} error={problems.cashback} hint={sums.cashbackLeft > 0 ? `The customer has ${inr(sums.cashbackLeft)} cashback from this order.` : "No cashback on this order."}
            onChange={(e) => take("cashback", e.target.value.replace(/[^\d.]/g, ""))}
          />
          <Field label="Pick-up charge" optional prefix="₹" inputMode="decimal" value={taken.charge} error={problems.charge} hint="If bringing it back cost money." onChange={(e) => take("charge", e.target.value.replace(/[^\d.]/g, ""))} />
          {sums.chargeTaken > 0 && <Field label="What is the charge for?" value={taken.chargeFor} maxLength={60} onChange={(e) => take("chargeFor", e.target.value)} className="sm:col-span-2" />}
        </div>
      </Card>

      <Card className="p-4 sm:p-5 lg:sticky lg:top-6">
        <h3 className={H3}>Refund</h3>
        <Refund sums={sums} chargeFor={taken.chargeFor} />
        <Button disabled={!desk.isReady || desk.isSaving} onClick={ask} className="mt-5 min-h-12 w-full text-[15px]">
          {desk.isSaving ? <><Spinner /> Saving</> : "Record return"}
        </Button>
      </Card>
    </div>
  );
}
