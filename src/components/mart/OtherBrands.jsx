import { rupees } from "../../utils/priceDisplay";
import { gradeName, loadInOtherBrands } from "../../utils/martListings";

/** What the load would cost in one other brand. Only shown to inform: the customer changes the load themselves */
export default function OtherBrands({ load, listings, showShop }) {
  const usable = load.lines.length > 0 && !load.hasProblems && !load.otherDistrict;
  const offers = usable ? loadInOtherBrands(load.lines, load.total, listings) : [];
  const current = new Set(load.lines.map((l) => l.productId));
  const loadGrades = new Set(listings.filter((p) => current.has(p.id)).map((p) => gradeName(p.grade)));
  const others = listings.filter((p) => current.size > 1 || !current.has(p.id)).length;
  if (offers.length === 0) return null;

  return (
    <section className="space-y-2.5" aria-labelledby="mart-other-brands" data-testid="mart-other-brands">
      <div>
        <h2 id="mart-other-brands" className="text-base font-semibold tracking-tight text-navy-950">This load in one other brand</h2>
        <p className="mt-0.5 text-[13px] leading-snug text-slate-600 tabular-nums">
          The same thicknesses and at least the same weight, delivery included. Yours is ₹{rupees(load.total)} now.
        </p>
      </div>
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200/80">
        {offers.map((offer) => (
          <li key={offer.product.id} className="px-4 py-3">
            <p className="text-sm leading-snug text-navy-950">
              <span className="line-clamp-2 font-semibold">{offer.product.name}</span>
              <span className="block text-[13px] text-slate-500">
                {gradeName(offer.product.grade) || "Grade not given"}
                {!loadGrades.has(gradeName(offer.product.grade)) && <span className="font-medium text-amber-700">, not the grade in your load</span>}
                {showShop && offer.product.vendorName ? `, from ${offer.product.vendorName}` : ""}
              </span>
              <span className="block text-[13px] text-slate-600 tabular-nums">
                ₹{rupees(offer.cost)}{offer.kg !== load.kg && ` for ${rupees(offer.kg)} kg`},{" "}
                <span className={offer.saving > 0 ? "font-semibold text-emerald-700" : ""}>
                  {offer.saving === 0 ? "the same" : `₹${rupees(Math.abs(offer.saving))} ${offer.saving > 0 ? "less" : "more"}`}
                </span>
              </span>
            </p>
          </li>
        ))}
      </ul>
      {offers.length < others && <p className="text-[13px] leading-snug text-slate-500">Brands without every thickness in your load, or without enough stock, are left out.</p>}
    </section>
  );
}
