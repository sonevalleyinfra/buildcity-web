import { useState } from "react";
import { CheckIcon, TruckIcon } from "../ui/Icons";
import { useCart } from "../../context/CartContext";
import { findSize, formatQty, LOOSE_LOADS, MAX_LOOSE_QTY, NO_SIZE, round2, sellableSizes, sizeText } from "../../utils/steelPricing";
import { isTmtItem, makeTmtCartItem, priceCartItems } from "../../utils/tmtCart";
import { rupees } from "../../utils/priceDisplay";
import TmtQtyInput from "./TmtQtyInput";

const [TROLLEY] = LOOSE_LOADS;

// "About 2½ trolleys": the load people picture when they hear a CFT figure
function loadsText(qty) {
  const halves = Math.round((qty / TROLLEY.qty) * 2) / 2;
  if (halves < 0.5) return "Less than half a trolley";
  const whole = Math.floor(halves);
  const text = `${whole || ""}${halves % 1 ? "½" : ""}`;
  return `About ${text} ${halves > 1 ? "trolleys" : "trolley"}`;
}

/** Product page for sand and gitti: size (where the material has sizes), quantity in CFT, and the full cost with delivery */
export default function LooseBuyPanel({ product, onBuyNow }) {
  const { items, addTmt } = useCart();
  const { tmt } = product;
  const sizes = sellableSizes(tmt);
  const sized = !(sizes.length === 1 && sizes[0].mm === NO_SIZE);
  const [chosenMm, setChosenMm] = useState(null);
  const [wantedQty, setWantedQty] = useState(Math.max(tmt.minQty, TROLLEY.qty));
  const [justAdded, setJustAdded] = useState(false);

  // 20 mm is the usual gitti for slab and column work
  const size = findSize(tmt, chosenMm) || findSize(tmt, 20) || sizes[0];
  const qty = Math.max(1, Math.min(wantedQty, MAX_LOOSE_QTY));
  const inCartQty = items.filter((i) => isTmtItem(i) && i.productId === product.id).reduce((sum, i) => sum + (Number(i.qty) || 0), 0);

  const line = makeTmtCartItem(product, size.mm, qty);
  const { items: [priced], tmtVendors: [delivery] } = priceCartItems([line]);
  const goods = round2(priced.price * qty);
  // Buy Now orders this line alone, so it needs the minimum by itself; the cart can reach it across sizes
  const short = Math.max(0, tmt.minQty - qty);
  const name = sizeText("CFT", size.mm);

  const nudges = [
    short > 0 && { key: "minimum", add: short, text: "to reach the minimum order" },
    delivery.next && {
      key: "delivery",
      add: Math.ceil(delivery.next.addKg),
      text: delivery.next.charge === 0 ? "for free delivery" : `to bring delivery down to ₹${rupees(delivery.next.charge)}`,
    },
    priced.nextStep && { key: "bulk", add: Math.ceil(priced.nextStep.minKg - qty), text: `for ${priced.nextStep.pct}% off` },
  ].filter((n) => n && qty + n.add <= MAX_LOOSE_QTY);

  const add = () => {
    addTmt(product, size.mm, qty);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1500);
  };

  return (
    <div className="mb-8 space-y-5" data-testid="loose-buy-panel">
      <div>
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <span className="text-3xl font-semibold tracking-tight text-navy-950 tabular-nums">₹{rupees(size.rate)}</span>
          <span className="text-sm text-slate-500">/ CFT{sized ? ` for ${name}` : ""}</span>
        </div>
        <p className="mt-1 text-sm text-slate-600 tabular-nums">
          ₹{rupees(Math.round(size.rate * TROLLEY.qty))} for a tractor trolley (about {TROLLEY.qty} CFT)
        </p>
      </div>

      {sized && (
        <div>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">Size</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Size">
            {sizes.map((s) => {
              const on = s.mm === size.mm;
              return (
                <button
                  key={s.mm} type="button" role="radio" aria-checked={on} onClick={() => setChosenMm(s.mm)}
                  className={`min-h-[52px] min-w-[84px] cursor-pointer rounded-xl px-3 py-1.5 text-left transition-colors tabular-nums ${
                    on ? "bg-brand-50 ring-2 ring-brand-600" : "bg-white ring-1 ring-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <span className={`block text-sm font-semibold ${on ? "text-brand-800" : "text-navy-950"}`}>{s.mm} mm</span>
                  <span className="block text-xs text-slate-500">₹{rupees(s.rate)} / CFT</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <span className="mb-1.5 block text-sm font-medium text-slate-700">Quantity</span>
        <div className="flex flex-wrap items-center gap-2">
          <TmtQtyInput value={qty} max={MAX_LOOSE_QTY} perKg unit="CFT" label="quantity in CFT" onChange={setWantedQty} />
          {LOOSE_LOADS.filter((load) => load.qty >= tmt.minQty).map((load) => (
            <button
              key={load.name} type="button" onClick={() => setWantedQty(load.qty)} aria-pressed={qty === load.qty}
              className={`h-11 cursor-pointer rounded-xl px-3 text-sm font-medium transition-colors tabular-nums ${
                qty === load.qty ? "bg-brand-50 text-brand-800 ring-2 ring-brand-600" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
              }`}
            >
              {load.name} <span className="text-slate-500">{load.qty}</span>
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-slate-500 tabular-nums">{loadsText(qty)}. Minimum order {formatQty("CFT", tmt.minQty)}.</p>
      </div>

      <div className="rounded-2xl bg-white p-4 text-sm ring-1 ring-slate-200/80" data-testid="loose-cost">
        <dl className="space-y-2 text-slate-600 tabular-nums">
          <div className="flex justify-between gap-3">
            <dt>{formatQty("CFT", qty)} × ₹{rupees(priced.price)}</dt>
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
                <span>Add <strong className="font-semibold">{formatQty("CFT", n.add)}</strong> more {n.text}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {inCartQty > 0 && (
        <p className="text-xs text-slate-500 tabular-nums">
          {formatQty("CFT", inCartQty)} of this is already in your cart.{sized ? " All sizes count together for the minimum, bulk discount and delivery." : ""}
        </p>
      )}
      {short > 0 && sized && (
        <p className="text-[13px] leading-snug text-slate-600 tabular-nums">
          Orders start at {formatQty("CFT", tmt.minQty)}. Add this to your cart and mix sizes to reach it.
        </p>
      )}

      <div className="flex gap-3">
        <button
          type="button" onClick={add}
          className={`inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl border text-sm font-semibold transition-colors active:scale-[0.98] cursor-pointer ${
            justAdded ? "border-emerald-600 bg-emerald-50 text-emerald-700" : "border-brand-600 bg-white text-brand-700 hover:bg-brand-50"
          }`}
        >
          {justAdded && <CheckIcon className="h-4 w-4" strokeWidth={2.4} />}
          {justAdded ? "Added to Cart" : "Add to Cart"}
        </button>
        <button
          type="button" onClick={() => onBuyNow(line)} disabled={short > 0}
          className="h-12 flex-1 rounded-xl bg-brand-600 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(154,52,18,0.3)] transition-colors hover:bg-brand-700 active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none"
        >
          Buy Now
        </button>
      </div>

      <p className="text-xs leading-relaxed text-slate-500">
        Measured loose at loading; a little settling on the way is normal. Sand and gitti can't be returned once unloaded.
      </p>
    </div>
  );
}
