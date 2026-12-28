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

  return (
    <div>
      <p className="mb-2 text-[15px] font-semibold text-navy-950">How many {unitWord === "pack" ? "packs" : `${unitWord}s`.replace(/([sxh])s$/, "$1es")}?</p>
      <div className="divide-y divide-cement-200 overflow-hidden rounded-2xl bg-white ring-1 ring-cement-200">
        {packs.map((pack, i) => {
          const isSelected = pack === selected;
          return (
            <button
              key={`${pack.qty}-${pack.price}`}
              type="button"
              onClick={() => onSelect(pack)}
              aria-pressed={isSelected}
              className={`flex min-h-14 w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left transition-colors ${isSelected ? "bg-cement-100" : "hover:bg-cement-50"}`}
            >
              <span
                aria-hidden="true"
                className={`h-[18px] w-[18px] shrink-0 rounded-full border bg-white transition-[border-width] ${isSelected ? "border-[6px] border-navy-950" : "border-slate-400"}`}
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-[15px] font-semibold text-navy-950 tabular-nums">{pack.label}</span>
                  {hasOneLowest && rates[i].price === lowest && (
                    <span className="whitespace-nowrap rounded-md bg-emerald-700 px-1.5 py-px text-[11px] font-semibold text-white">Best rate</span>
                  )}
                </span>
                {pack.qty > 1 && <span className="mt-0.5 block text-xs text-slate-600 tabular-nums">Total ₹{rupees(pack.price)}</span>}
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-navy-950">
                  <span className="rate text-[21px]">₹{rupees(rates[i].price)}</span>
                  <span className="text-xs text-slate-600"> / {unitWord}</span>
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
