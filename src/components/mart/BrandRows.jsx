import { Link } from "react-router-dom";
import { PlusIcon, TrashIcon } from "../ui/Icons";
import TmtQtyInput from "../tmt/TmtQtyInput";
import BrandMark from "./BrandMark";
import { rupees } from "../../utils/priceDisplay";
import { formatQty } from "../../utils/steelPricing";
import { tmtLineId } from "../../utils/tmtCart";
import { addStep, gradeName } from "../../utils/martListings";

/** Phone view: one row per brand for the chosen thickness, cheapest first */
export default function BrandRows({ offers, mm, basisKg, showShop, load }) {
  return (
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200/80">
      {offers.map(({ product, size, perKg, cost, extra, isLowest, soldOut }) => {
        const { tmt } = product;
        const perBar = tmt.sellBy === "PIECE";
        const line = load.lineFor(tmtLineId(product.id, mm));
        const left = load.leftOf(product);
        const step = Math.min(addStep(tmt), left);
        return (
          <li key={product.id} className="p-4" data-testid="mart-brand">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <BrandMark product={product} />
                <div className="min-w-0">
                  <Link to={`/product/${product.id}`} className="line-clamp-2 text-[15px] font-semibold leading-snug text-navy-950 hover:text-brand-700">
                    {product.name}
                  </Link>
                  <p className="mt-0.5 text-[13px] leading-snug text-slate-500">
                    {gradeName(product.grade) || "Grade not given"}{showShop && product.vendorName ? `, from ${product.vendorName}` : ""}
                  </p>
                </div>
              </div>
              <p className="shrink-0 text-right tabular-nums">
                <span className="text-xl font-semibold tracking-tight text-navy-950">₹{rupees(perKg)}</span>
                <span className="text-[13px] text-slate-500"> / kg</span>
                {perBar && <span className="block text-[13px] text-slate-500">₹{rupees(size.rate)} a bar</span>}
                {!perBar && size.mrp > size.rate && <span className="block text-[13px] text-slate-400 line-through">₹{rupees(size.mrp)}</span>}
              </p>
            </div>

            <div className="mt-3 flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <p className="min-w-0 grow basis-28 text-[13px] leading-snug text-slate-600 tabular-nums">
                ₹{rupees(cost)} for {rupees(basisKg)} kg
                {isLowest && offers.length > 1 && <span className="block font-semibold text-emerald-700">Lowest rate</span>}
                {extra > 0 && !soldOut && <span className="block text-slate-500">₹{rupees(extra)} more than the lowest</span>}
              </p>
              {soldOut ? (
                <span className="shrink-0 text-sm font-medium text-slate-500">Out of stock</span>
              ) : line ? (
                <span className="ml-auto flex shrink-0 items-center">
                  <button
                    type="button" onClick={() => load.remove(line.id)} aria-label={`Remove ${line.name}`}
                    className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  >
                    <TrashIcon className="h-[18px] w-[18px]" />
                  </button>
                  <TmtQtyInput value={line.qty} max={line.qty + left} perKg={!perBar} label={`${line.name} quantity`} onChange={(qty) => load.setQty(line.id, qty)} />
                </span>
              ) : (
                <button
                  type="button" disabled={step < 1} onClick={() => load.add(product, mm, step)} aria-label={`Add ${formatQty(tmt.sellBy, step)} of ${product.name}, ${mm} mm`}
                  className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-brand-600 bg-white px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 active:scale-[0.97] cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 tabular-nums"
                >
                  <PlusIcon className="h-4 w-4" strokeWidth={2.4} />
                  Add {formatQty(tmt.sellBy, step || addStep(tmt))}
                </button>
              )}
            </div>
            {!soldOut && left < addStep(tmt) && (
              <p className="mt-2 text-[13px] font-medium text-amber-700 tabular-nums">
                {left < 1 ? "No more stock to add." : `Only ${formatQty(tmt.sellBy, left)} left.`}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
