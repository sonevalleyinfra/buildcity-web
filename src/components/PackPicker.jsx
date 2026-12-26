import { packRateOf } from "../utils/productPacks";
import { rupees } from "../utils/priceDisplay";

/**
 * The quantities a product is sold in, as one rate list: the price per bag is what the customer compares,
 * the total for that quantity sits under it.
 */
export default function PackPicker({ packs, selected, onSelect, unitWord }) {
  const rates = packs.map(packRateOf);
  const lowest = Math.min(...rates.map((r) => r.price));
  const hasOneLowest = packs.length > 1 && rates.filter((r) => r.price === lowest).length === 1;
  const mrp = rates.every((r) => r.mrp === rates[0].mrp && r.mrp > r.price) ? rates[0].mrp : null;

  return (
    <div>
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <span className="text-sm font-semibold text-navy-950">Select quantity</span>
        {mrp && <span className="text-xs text-slate-500 tabular-nums">MRP ₹{rupees(mrp)} / {unitWord}</span>}
      </div>
      <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
        {packs.map((pack, i) => {
          const isSelected = pack === selected;
          return (
            <button
              key={`${pack.qty}-${pack.price}`}
              type="button"
              onClick={() => onSelect(pack)}
              aria-pressed={isSelected}
              className={`flex w-full cursor-pointer items-center gap-3 px-3.5 py-3 text-left transition-colors ${isSelected ? "bg-brand-50" : "hover:bg-slate-50"}`}
            >
              <span
                aria-hidden="true"
                className={`h-[18px] w-[18px] shrink-0 rounded-full border bg-white ${isSelected ? "border-[5px] border-brand-600" : "border-slate-300"}`}
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-[15px] font-semibold text-navy-950 tabular-nums">{pack.label}</span>
                  {hasOneLowest && rates[i].price === lowest && (
                    <span className="whitespace-nowrap rounded-full bg-emerald-600 px-1.5 py-px text-[11px] font-semibold text-white">Best rate</span>
                  )}
                </span>
                {pack.qty > 1 && <span className="mt-0.5 block text-xs text-slate-500 tabular-nums">Total ₹{rupees(pack.price)}</span>}
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-[15px] font-semibold text-navy-950 tabular-nums">
                  ₹{rupees(rates[i].price)}
                  <span className="text-xs font-normal text-slate-500"> / {unitWord}</span>
                </span>
                {pack.discountPct > 0 && <span className="mt-0.5 block text-xs font-medium text-emerald-700 tabular-nums">{pack.discountPct}% off</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
