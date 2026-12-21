import { useId, useState } from "react";
import { CheckIcon, TruckIcon } from "../ui/Icons";
import { useCart } from "../../context/CartContext";
import { useAdmin } from "../../context/AdminContext";
import { discountPercent } from "../../utils/priceDisplay";
import { findSize, formatQty, lineKg, round2, sellableSizes, unitWord } from "../../utils/steelPricing";
import { barsFor, isTmtItem, makeTmtCartItem, maxTmtQty, priceCartItems } from "../../utils/tmtCart";
import { findMart, missingKg } from "../../utils/martMinimum";
import TmtQtyInput from "./TmtQtyInput";
import { rupees } from "../../utils/priceDisplay";

/** Product page for TMT: thickness dropdown, kg or bars, and the full cost including bulk discount and delivery */
export default function TmtBuyPanel({ product, onBuyNow }) {
  const { items, addTmt } = useCart();
  const { marts } = useAdmin();
  const { tmt } = product;
  const selectId = useId();
  const minimumId = useId();
  const perKg = tmt.sellBy !== "PIECE";
  const unit = unitWord(tmt.sellBy);
  const sizes = sellableSizes(tmt);
  const [chosenMm, setChosenMm] = useState(null);
  const [wantedQty, setWantedQty] = useState(perKg ? 100 : 10);
  const [justAdded, setJustAdded] = useState(false);

  // 12 mm is the usual size; a size that goes off sale falls back to one that is on sale
  const size = findSize(tmt, chosenMm) || findSize(tmt, 12) || sizes[0];
  const inCart = items.filter((i) => isTmtItem(i) && i.productId === product.id);
  const left = maxTmtQty(tmt, product.stockQty) - inCart.reduce((sum, i) => sum + (Number(i.qty) || 0), 0);
  const inCartKg = round2(inCart.reduce((sum, i) => sum + (Number(i.kg) || 0), 0));
  const max = maxTmtQty(tmt, product.stockQty);
  const outOfStock = max < 1;
  const qty = Math.max(1, Math.min(wantedQty, max));

  const line = makeTmtCartItem(product, size.mm, qty);
  const { items: [priced], tmtVendors: [delivery] } = priceCartItems([line]);
  const goods = round2(priced.price * qty);
  const kg = lineKg(tmt.sellBy, size.kgPerBar, qty);
  // Buy Now orders this line alone, so it needs the minimum by itself; the cart can reach it with other brands and sizes
  const mart = findMart(marts, "tmt");
  const shortKg = missingKg(kg, mart);
  const mrpOff = discountPercent(size.rate, size.mrp);

  // "Add 300 kg more", in bars for brands sold by the bar. Hidden when there isn't enough stock to do it.
  const moreFor = (addKg) => (perKg ? Math.ceil(addKg) : barsFor(addKg, size.kgPerBar));
  const nudges = [
    shortKg > 0 && { key: "minimum", add: moreFor(shortKg), text: "to buy this alone" },
    delivery.next && {
      key: "delivery",
      add: moreFor(delivery.next.addKg),
      text: delivery.next.charge === 0 ? "for free delivery" : `to bring delivery down to ₹${rupees(delivery.next.charge)}`,
    },
    priced.nextStep && { key: "bulk", add: moreFor(priced.nextStep.minKg - kg), text: `for ${priced.nextStep.pct}% off` },
  ].filter((n) => n && qty + n.add <= max);

  const add = () => {
    addTmt(product, size.mm, qty);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1500);
  };

  return (
    <div className="mb-8 space-y-5" data-testid="tmt-buy-panel">
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <span className="text-3xl font-semibold tracking-tight text-navy-950 tabular-nums">₹{rupees(size.rate)}</span>
        <span className="text-sm text-slate-500">/ {unit} for {size.mm} mm</span>
        {size.mrp > size.rate && <span className="text-sm text-slate-400 line-through tabular-nums">₹{rupees(size.mrp)}</span>}
        {mrpOff > 0 && (
          <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/15 tabular-nums">
            {mrpOff}% off
          </span>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={selectId} className="mb-1.5 block text-sm font-medium text-slate-700">Thickness</label>
          <select
            id={selectId} value={size.mm} onChange={(e) => setChosenMm(Number(e.target.value))}
            className="h-11 w-full cursor-pointer rounded-xl border border-slate-200 bg-white px-3 text-base sm:text-sm font-semibold text-navy-950 tabular-nums outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"
          >
            {sizes.map((s) => (
              <option key={s.mm} value={s.mm}>{s.mm} mm, ₹{rupees(s.rate)} / {unit}</option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">1 bar ({tmt.barLengthM} m) weighs {size.kgPerBar} kg</p>
        </div>
        <div>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">Quantity</span>
          <TmtQtyInput value={qty} max={max} perKg={perKg} label={perKg ? "quantity in kg" : "quantity in bars"} onChange={setWantedQty} disabled={outOfStock} />
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {perKg ? `About ${formatQty("PIECE", Math.max(1, Math.round(kg / size.kgPerBar)))}` : `= ${rupees(kg)} kg`}
          </p>
        </div>
      </div>

      {!outOfStock && (
        <div className="rounded-2xl bg-white p-4 text-sm ring-1 ring-slate-200/80" data-testid="tmt-cost">
          <dl className="space-y-2 text-slate-600 tabular-nums">
            <div className="flex justify-between gap-3">
              <dt>{formatQty(tmt.sellBy, qty)} × ₹{rupees(priced.price)}</dt>
              <dd className="font-medium text-navy-950">₹{rupees(goods)}</dd>
            </div>
            {priced.pct > 0 && (
              <div className="flex justify-between gap-3 text-emerald-700">
                <dt>{priced.pct}% bulk discount included</dt>
                <dd>You save ₹{rupees(round2((size.rate - priced.price) * qty))}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt>Delivery</dt>
              <dd className={delivery.charge === 0 ? "font-medium text-emerald-700" : ""}>{delivery.charge === 0 ? "Free" : `₹${rupees(delivery.charge)}`}</dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-slate-100 pt-2 text-base font-semibold text-navy-950">
              <dt>Total</dt>
              <dd>₹{rupees(Math.round(goods + delivery.charge))}</dd>
            </div>
          </dl>
          {nudges.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {nudges.map((n) => (
                <button
                  key={n.key} type="button" onClick={() => setWantedQty(qty + n.add)}
                  className="flex min-h-[36px] w-full items-center gap-2 rounded-xl bg-brand-50 px-3 py-1.5 text-left text-[13px] text-navy-950 hover:bg-brand-100 cursor-pointer tabular-nums"
                >
                  <TruckIcon className={`h-4 w-4 shrink-0 text-brand-700 ${n.key === "delivery" ? "" : "hidden"}`} />
                  <span>Add <strong className="font-semibold">{formatQty(tmt.sellBy, n.add)}</strong> more {n.text}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {inCart.length > 0 && (
        <p className="text-xs text-slate-500 tabular-nums">
          {rupees(inCartKg)} kg of this is already in your cart. All thicknesses count together for the bulk discount and delivery.
        </p>
      )}
      {left < qty && !outOfStock && (
        <p className="text-xs font-medium text-amber-700 tabular-nums">
          {left < 1 ? "All the available stock is already in your cart." : `Only ${formatQty(tmt.sellBy, left)} more available.`}
        </p>
      )}

      {shortKg > 0 && !outOfStock && (
        <p id={minimumId} className="text-[13px] leading-snug text-slate-600 tabular-nums">
          TMT orders start at {rupees(mart.minQty)} kg. Add this to your cart and mix any brands and thicknesses to reach it.
        </p>
      )}

      {outOfStock ? (
        <button type="button" disabled className="h-12 w-full cursor-not-allowed rounded-xl bg-slate-100 text-sm font-semibold text-slate-500">
          Out of stock
        </button>
      ) : (
        <div className="flex gap-3">
          <button
            type="button" onClick={add} disabled={left < qty && !justAdded}
            className={`inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl border text-sm font-semibold transition-colors active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
              justAdded ? "border-emerald-600 bg-emerald-50 text-emerald-700" : "border-brand-600 bg-white text-brand-700 hover:bg-brand-50"
            }`}
          >
            {justAdded && <CheckIcon className="h-4 w-4" strokeWidth={2.4} />}
            {justAdded ? "Added to Cart" : "Add to Cart"}
          </button>
          <button
            type="button" onClick={() => onBuyNow(line)} disabled={shortKg > 0} aria-describedby={shortKg > 0 ? minimumId : undefined}
            className="h-12 flex-1 rounded-xl bg-brand-600 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(154,52,18,0.3)] transition-colors hover:bg-brand-700 active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 disabled:shadow-none"
          >
            Buy Now
          </button>
        </div>
      )}
    </div>
  );
}
