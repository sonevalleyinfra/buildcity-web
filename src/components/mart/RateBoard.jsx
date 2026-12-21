import { Link } from "react-router-dom";
import BarEnd from "./BarEnd";
import BrandMark from "./BrandMark";
import { rupees } from "../../utils/priceDisplay";
import { formatQty } from "../../utils/steelPricing";
import { tmtLineId } from "../../utils/tmtCart";
import { addStep, compareBrands, gradeName } from "../../utils/martListings";

/** Desktop view: brands down, thicknesses across. Clicking a rate adds that thickness to the load. */
export default function RateBoard({ listings, sizes, mm: orderMm, basisKg, showShop, load }) {
  const offers = new Map(sizes.flatMap((mm) => compareBrands(listings, mm, basisKg).map((o) => [tmtLineId(o.product.id, mm), o])));
  // Cheapest first in the chosen thickness, then the brands that don't sell it
  const ranked = compareBrands(listings, orderMm, basisKg).map((o) => o.product);
  const rows = [...ranked, ...listings.filter((p) => !ranked.includes(p))];

  return (
    <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-slate-200/80 custom-scrollbar">
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">TMT rates per kg by brand and thickness. Choose a rate to add it to your load.</caption>
        <thead>
          <tr className="border-b border-slate-200 align-bottom">
            <th scope="col" className="sticky left-0 z-10 min-w-[220px] bg-white px-4 pb-3 pt-4 text-sm font-medium text-slate-500">Brand</th>
            {sizes.map((mm) => (
              <th key={mm} scope="col" className="min-w-[88px] px-1 pb-3 pt-4 text-sm font-semibold text-navy-950 tabular-nums">
                <span className="flex flex-col items-center gap-1.5"><BarEnd mm={mm} />{mm} mm</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((product) => {
            const left = load.leftOf(product);
            const step = Math.min(addStep(product.tmt), left);
            return (
              <tr key={product.id} className="border-b border-slate-100 last:border-0" data-testid="mart-brand">
                <th scope="row" className="sticky left-0 z-10 max-w-[280px] bg-white px-4 py-3 font-normal">
                  <span className="flex items-center gap-3">
                    <BrandMark product={product} />
                    <span className="min-w-0">
                      <Link to={`/product/${product.id}`} className="line-clamp-2 text-[15px] font-semibold leading-snug text-navy-950 hover:text-brand-700">{product.name}</Link>
                      <span className="mt-0.5 block text-[13px] leading-snug text-slate-500">
                        {gradeName(product.grade) || "Grade not given"}{showShop && product.vendorName ? `, from ${product.vendorName}` : ""}
                      </span>
                      {left < addStep(product.tmt) && (
                        <span className="mt-0.5 block text-[13px] font-medium text-amber-700 tabular-nums">
                          {left < 1 ? (Number(product.stockQty) >= 1 ? "No more stock to add" : "Out of stock") : `Only ${formatQty(product.tmt.sellBy, left)} left`}
                        </span>
                      )}
                    </span>
                  </span>
                </th>
                {sizes.map((mm) => {
                  const offer = offers.get(tmtLineId(product.id, mm));
                  if (!offer) return <td key={mm} className="px-1 py-2 text-center text-sm text-slate-300"><span aria-hidden="true">–</span><span className="sr-only">Not sold</span></td>;
                  const line = load.lineFor(tmtLineId(product.id, mm));
                  return (
                    <td key={mm} className="p-1">
                      <button
                        type="button" disabled={step < 1} onClick={() => load.add(product, mm, step)}
                        aria-label={`Add ${formatQty(product.tmt.sellBy, step)} of ${product.name}, ${mm} mm, at ₹${rupees(offer.perKg)} per kg${line ? `. ${formatQty(product.tmt.sellBy, line.qty)} in your load` : ""}`}
                        className={`flex min-h-[60px] w-full flex-col items-center justify-center rounded-xl px-1 tabular-nums transition-colors active:scale-[0.97] cursor-pointer disabled:cursor-not-allowed ${
                          line ? "bg-navy-950 text-white hover:bg-navy-900" : offer.isLowest && listings.length > 1 ? "bg-emerald-50 text-navy-950 hover:bg-emerald-100" : "text-navy-950 hover:bg-slate-100"
                        } ${offer.soldOut ? "opacity-45" : ""}`}
                      >
                        <span className="text-base font-semibold leading-tight">₹{rupees(offer.perKg)}</span>
                        <span className={`text-xs leading-tight ${line ? "text-slate-300" : offer.isLowest ? "font-semibold text-emerald-700" : "text-slate-500"}`}>
                          {line ? formatQty(product.tmt.sellBy, line.qty) : offer.isLowest ? (listings.length > 1 ? "Lowest" : "") : offer.soldOut ? "" : `+₹${rupees(offer.extra)}`}
                        </span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
