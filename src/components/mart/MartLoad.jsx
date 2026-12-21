import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDownIcon, TrashIcon } from "../ui/Icons";
import TmtQtyInput from "../tmt/TmtQtyInput";
import { rupees } from "../../utils/priceDisplay";
import { RIBS } from "./ribs";

// How a load is built, shown while it is still empty
const STEPS = (minQty) => [
  "Click a rate on the board to add that brand and thickness.",
  "Change the quantity here, and mix any brands you like.",
  `At ${rupees(minQty)} kg, review the order and place it.`,
];

// How far one shop's part has come, with marks at the minimum and at the next cheaper delivery
function LoadTrack({ kg, next, minQty }) {
  const goal = Math.max(minQty, kg, next ? kg + next.addKg : 0);
  const marks = [minQty, next && kg + next.addKg].filter((m) => m && m < goal);
  return (
    <div
      className="relative h-2.5 overflow-hidden rounded-full bg-slate-200"
      role="progressbar" aria-label="Progress to the minimum order" aria-valuemin={0} aria-valuemax={minQty} aria-valuenow={Math.min(kg, minQty)} aria-valuetext={`${rupees(kg)} kg of ${rupees(minQty)} kg`}
    >
      <div
        className={`h-full w-full transition-transform duration-200 ease-out motion-reduce:transition-none ${kg >= minQty ? "bg-emerald-600" : "bg-brand-500"}`}
        style={{ ...RIBS, transform: `translateX(${Math.min(0, (kg / goal) * 100 - 100)}%)` }}
      />
      {marks.map((m) => <span key={m} className="absolute inset-y-0 w-0.5 bg-navy-950" style={{ left: `${(m / goal) * 100}%` }} />)}
    </div>
  );
}

function Progress({ load, minQty }) {
  const shops = load.shops.length > 0 ? load.shops : [{ vendorId: "none", kg: 0, next: null }];
  return (
    <div className="space-y-2.5">
      {shops.map((shop) => (
        <div key={shop.vendorId}>
          {shops.length > 1 && <p className="mb-1 truncate text-[13px] text-slate-600 tabular-nums">{shop.vendorName}: {rupees(shop.kg)} kg</p>}
          <LoadTrack kg={shop.kg} next={shop.next} minQty={minQty} />
        </div>
      ))}
    </div>
  );
}

// The one thing to do next
function NextStep({ load, minQty }) {
  const [short] = load.shortfalls;
  const cheaper = load.shops.find((s) => s.next);
  let text = "Delivery is free.";
  if (load.lines.length === 0) text = `Orders start at ${rupees(minQty)} kg, in any mix of brands and thicknesses.`;
  else if (load.otherDistrict) text = `Your cart has ${load.otherDistrict} rates. Open it to change them to ${load.districtName} rates.`;
  else if (load.hasProblems) text = "Some lines in your load can't be ordered as they are. Remove or lower them to continue.";
  else if (short) text = `Add ${rupees(short.addKg)} kg more${load.shops.length > 1 && short.vendorName ? ` from ${short.vendorName}` : ""} to place the order.`;
  else if (cheaper) text = `Add ${rupees(cheaper.next.addKg)} kg more ${cheaper.next.charge === 0 ? "for free delivery" : `to bring delivery down to ₹${rupees(cheaper.next.charge)}`}.`;
  else if (load.delivery > 0) text = "Ready to order.";
  return <p role="status" className="text-[13px] leading-snug text-slate-600 tabular-nums">{text}</p>;
}

function LoadLines({ load }) {
  return (
    <ul className="divide-y divide-slate-100">
      {load.lines.map((line) => (
        <li key={line.id} className="py-3" data-testid="mart-line">
          <div className="flex items-start justify-between gap-3">
            <p className="min-w-0 text-sm font-semibold leading-snug text-navy-950">
              {line.name}
              <span className="block text-[13px] font-normal text-slate-500 tabular-nums">
                {!line.sizeUnavailable && `₹${rupees(line.price)} / ${line.unit}${line.pct > 0 ? `, ${line.pct}% bulk discount` : ""}`}
                {load.shops.length > 1 && <span className="block">{line.vendorName}</span>}
              </span>
              {line.problem && <span className="block text-[13px] font-medium text-rose-700 tabular-nums">{line.problem.text}</span>}
            </p>
            {!line.sizeUnavailable && <p className="shrink-0 text-sm font-semibold text-navy-950 tabular-nums">₹{rupees(Math.round(line.price * line.qty))}</p>}
          </div>
          <div className="mt-2 flex items-center justify-end">
            {(!line.problem || line.problem.canLower) && (
              <TmtQtyInput
                size="sm" value={line.qty} max={line.qty + load.leftOfLine(line)} perKg={line.tmt.sellBy !== "PIECE"} label={`${line.name} quantity in load`}
                onChange={(qty) => load.setQty(line.id, qty)}
              />
            )}
            <span className="flex-1" />
            <button
              type="button" onClick={() => load.remove(line.id)} aria-label={`Remove ${line.name} from load`}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
            >
              <TrashIcon className="h-[18px] w-[18px]" />
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

const REVIEW = "inline-flex h-12 items-center justify-center rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-700 active:scale-[0.98]";

/** Desktop: the load stays beside the board */
export function LoadPanel({ load, minQty }) {
  const empty = load.lines.length === 0;
  return (
    <aside aria-label="Your load" className="sticky top-24 hidden max-h-[calc(100vh-7rem)] flex-col rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 lg:flex" data-testid="mart-load-panel">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight text-navy-950">Your load</h2>
        <p className="text-lg font-semibold text-navy-950 tabular-nums">{rupees(load.kg)} kg</p>
      </div>
      <div className="mb-2 mt-3 space-y-2">
        <Progress load={load} minQty={minQty} />
        <NextStep load={load} minQty={minQty} />
      </div>
      {empty && (
        <ol className="mt-2 space-y-3 border-t border-slate-100 pt-4">
          {STEPS(minQty).map((step, i) => (
            <li key={step} className="flex items-start gap-3 text-[13px] leading-snug text-slate-600 tabular-nums">
              <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-navy-950">{i + 1}</span>
              {step}
            </li>
          ))}
        </ol>
      )}
      {!empty && (
        <>
          <div className="-mx-5 min-h-0 flex-1 overflow-y-auto border-t border-slate-100 px-5"><LoadLines load={load} /></div>
          <dl className="space-y-1.5 border-t border-slate-200 pt-3 text-sm text-slate-600 tabular-nums">
            <div className="flex justify-between"><dt>TMT</dt><dd>₹{rupees(Math.round(load.goods))}</dd></div>
            <div className="flex justify-between"><dt>Delivery</dt><dd>{load.delivery === 0 ? "Free" : `₹${rupees(load.delivery)}`}</dd></div>
            <div className="flex justify-between text-base font-semibold text-navy-950"><dt>Total</dt><dd>₹{rupees(load.total)}</dd></div>
          </dl>
          {(load.ready || load.otherDistrict) && <Link to="/cart" className={`${REVIEW} mt-4 w-full`}>{load.ready ? "Review order" : "Open cart"}</Link>}
        </>
      )}
    </aside>
  );
}

/** Phones: the load sits above the bottom menu and opens to show its lines */
export function LoadBar({ load, minQty }) {
  const [open, setOpen] = useState(false);
  const empty = load.lines.length === 0;
  const expanded = open && !empty;
  return (
    <section
      aria-label="Your load" data-testid="mart-load-bar"
      className="fixed inset-x-0 bottom-[calc(3.5rem+max(0.25rem,env(safe-area-inset-bottom)))] z-40 rounded-t-2xl bg-white px-4 pb-3 pt-3 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.25)] ring-1 ring-slate-200/80 lg:hidden"
    >
      <div className="mx-auto max-w-6xl">
        {expanded && (
          <div id="mart-load-lines" className="-mt-1 mb-2 max-h-[45vh] overflow-y-auto overscroll-contain border-b border-slate-200">
            <LoadLines load={load} />
          </div>
        )}
        <Progress load={load} minQty={minQty} />
        <div className="mt-2 flex min-h-11 items-center justify-between gap-3">
          <div className="min-w-0">
            {!empty && (
              <button
                type="button" onClick={() => setOpen(!open)} aria-expanded={expanded} aria-controls={expanded ? "mart-load-lines" : undefined}
                className="-my-1 flex min-h-9 items-center gap-1 text-base font-semibold text-navy-950 tabular-nums cursor-pointer"
              >
                {rupees(load.kg)} kg, ₹{rupees(load.total)}
                <ChevronDownIcon className={`h-4 w-4 text-slate-500 transition-transform duration-200 motion-reduce:transition-none ${expanded ? "" : "rotate-180"}`} strokeWidth={2.2} />
                <span className="sr-only">{expanded ? "Hide your load" : "Show your load"}</span>
              </button>
            )}
            <NextStep load={load} minQty={minQty} />
          </div>
          {load.ready || (load.otherDistrict && !empty) ? (
            <Link to="/cart" className={`${REVIEW} shrink-0`}>{load.ready ? "Review order" : "Open cart"}</Link>
          ) : (
            load.hasProblems && !expanded && <button type="button" onClick={() => setOpen(true)} className={`${REVIEW} shrink-0 cursor-pointer`}>Check load</button>
          )}
        </div>
      </div>
    </section>
  );
}
