import { useState } from "react";
import { CheckIcon } from "../ui/Icons";
import QtyStepper from "../ui/QtyStepper";
import { useCart } from "../../context/CartContext";
import { tinLabel } from "../../utils/paintPricing";
import { makePaintCartItem, tinChoices, tinsInCart, tinsLeft } from "../../utils/paintCart";
import { discountPercent, rupees } from "../../utils/priceDisplay";

const perLitre = (tin) => Math.round((tin.price / tin.ml) * 1000);

/** Tin size, number of tins and the total. Used in the card's sheet and on the product page. */
export default function TinPicker({ product, onAdded, onBuyNow }) {
  const { items, addItem } = useCart();
  const tins = tinChoices(product);
  const [chosenMl, setChosenMl] = useState(null);
  const [wanted, setWanted] = useState(1);
  const [justAdded, setJustAdded] = useState(false);

  const left = (tin) => tinsLeft(product, tin, items);
  const tin = tins.find((t) => t.ml === chosenMl) || tins.find((t) => left(t) > 0) || tins[0];
  if (!tin) return null;
  const max = left(tin);
  const qty = Math.max(1, Math.min(wanted, max));
  const label = (t) => (t.ml ? tinLabel(t.ml) : product.unit);
  const off = discountPercent(tin.price, tin.mrp);
  const inCart = tinsInCart(items, product.id);
  // The size that costs least per litre, when it saves something over the others
  const rates = tins.length > 1 ? tins.map(perLitre) : [];
  const bestRate = rates.length > 0 && Math.min(...rates) < Math.max(...rates) ? Math.min(...rates) : null;

  const add = () => {
    addItem(makePaintCartItem(product, tin), qty);
    setWanted(1);
    if (onAdded) return onAdded();
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1500);
  };

  return (
    <div className="space-y-5" data-testid="tin-picker">
      <div>
        <span className="mb-2 block text-sm font-medium text-slate-700">Tin size</span>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tin size">
          {tins.map((t) => {
            const on = t === tin;
            const none = left(t) < 1;
            return (
              <button
                key={t.ml ?? "unit"} type="button" role="radio" aria-checked={on} disabled={none} onClick={() => setChosenMl(t.ml)}
                className={`min-h-16 rounded-xl px-3 py-2 text-left tabular-nums transition-colors ${
                  none ? "cursor-not-allowed bg-slate-50 ring-1 ring-slate-200" : on ? "cursor-pointer bg-brand-50 ring-2 ring-brand-600" : "cursor-pointer bg-white ring-1 ring-slate-200 hover:bg-slate-50"
                }`}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className={`text-sm font-semibold ${none ? "text-slate-400" : on ? "text-brand-800" : "text-navy-950"}`}>{label(t)}</span>
                  <span className={`text-sm font-semibold ${none ? "text-slate-400" : "text-navy-950"}`}>₹{rupees(t.price)}</span>
                </span>
                <span className={`mt-0.5 block text-xs ${!none && perLitre(t) === bestRate ? "font-medium text-emerald-700" : "text-slate-500"}`}>
                  {none ? "Out of stock" : t.ml ? `₹${rupees(perLitre(t))} a litre` : ""}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-end justify-between gap-4">
        <div>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">Number of tins</span>
          <QtyStepper value={qty} max={max} disabled={max < 1} label="Number of tins" onChange={setWanted} />
        </div>
        <div className="text-right tabular-nums" data-testid="tin-total">
          <span className="block text-2xl font-semibold tracking-tight text-navy-950">₹{rupees(tin.price * qty)}</span>
          {off > 0 && (
            <span className="block text-xs text-slate-500">
              <s>₹{rupees(tin.mrp * qty)}</s> <span className="font-semibold text-emerald-700">{off}% off</span>
            </span>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex gap-3">
          <button
            type="button" onClick={add} disabled={max < 1}
            className={`inline-flex h-12 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition-colors active:scale-[0.98] disabled:cursor-not-allowed disabled:border-transparent disabled:bg-slate-100 disabled:text-slate-400 ${
              justAdded ? "border border-emerald-600 bg-emerald-50 text-emerald-700" : onBuyNow ? "border border-brand-600 bg-white text-brand-700 hover:bg-brand-50" : "bg-brand-600 text-white hover:bg-brand-700"
            }`}
          >
            {justAdded && <CheckIcon className="h-4 w-4" strokeWidth={2.4} />}
            {justAdded ? "Added to Cart" : "Add to Cart"}
          </button>
          {onBuyNow && (
            <button
              type="button" onClick={() => onBuyNow({ ...makePaintCartItem(product, tin), qty })} disabled={max < 1}
              className="h-12 flex-1 cursor-pointer rounded-xl bg-brand-600 text-sm font-semibold text-white transition-colors hover:bg-brand-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
            >
              Buy Now
            </button>
          )}
        </div>
        {inCart > 0 && (
          <p className="text-center text-xs text-slate-500 tabular-nums">
            {inCart} {inCart === 1 ? "tin" : "tins"} of this paint already in your cart{max < 1 ? ". That is all the shop has." : ""}
          </p>
        )}
      </div>
    </div>
  );
}
