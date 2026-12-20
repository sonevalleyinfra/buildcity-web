import { useState } from "react";
import { rupees } from "../../utils/priceDisplay";
import { makeTmtCartItem } from "../../utils/tmtCart";
import { gradeName, loadInOtherBrands } from "../../utils/martListings";

const signature = (lines) => lines.map((l) => `${l.id}:${l.qty}`).sort().join("|");

/** What the load would cost in one other brand, with a way to switch and to undo it */
export default function OtherBrands({ load, listings, showShop }) {
  const [switched, setSwitched] = useState(null); // { name, before, after }
  const usable = load.lines.length > 0 && !load.hasProblems && !load.otherDistrict;
  const offers = usable ? loadInOtherBrands(load.lines, load.total, listings) : [];
  const current = new Set(load.lines.map((l) => l.productId));
  const loadGrades = new Set(listings.filter((p) => current.has(p.id)).map((p) => gradeName(p.grade)));
  const nameOf = (p) => (showShop && p.vendorName ? `${p.name} from ${p.vendorName}` : p.name);
  const others = listings.filter((p) => current.size > 1 || !current.has(p.id)).length;
  const justSwitched = switched && !load.otherDistrict && switched.after === signature(load.lines) ? switched : null;
  if (offers.length === 0 && !justSwitched) return null;

  const change = ({ product, lines }) => {
    const newLines = lines.map(({ mm, qty }) => makeTmtCartItem(product, mm, qty));
    const before = load.replace(newLines);
    setSwitched({ name: nameOf(product), before, after: signature(newLines) });
  };

  return (
    <section className="space-y-2.5" aria-labelledby="mart-other-brands" data-testid="mart-other-brands">
      <div>
        <h2 id="mart-other-brands" className="text-base font-semibold tracking-tight text-navy-950">This load in one other brand</h2>
        <p className="mt-0.5 text-[13px] leading-snug text-slate-600 tabular-nums">
          The same thicknesses and at least the same weight, delivery included. Yours is ₹{rupees(load.total)} now.
        </p>
      </div>
      {justSwitched && (
        <p role="status" className="flex items-center justify-between gap-3 rounded-xl bg-slate-100 pl-4 pr-1 text-sm text-navy-950">
          Your load is now all {justSwitched.name}.
          <button
            type="button" onClick={() => load.replace(justSwitched.before)}
            className="min-h-11 shrink-0 px-3 font-semibold text-brand-700 hover:text-brand-600 cursor-pointer"
          >
            Undo
          </button>
        </p>
      )}
      {offers.length > 0 && (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200/80">
          {offers.map((offer) => (
            <li key={offer.product.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <p className="min-w-0 text-sm leading-snug text-navy-950">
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
              <button
                type="button" onClick={() => change(offer)} aria-label={`Switch my load to ${nameOf(offer.product)}`}
                className="h-11 shrink-0 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-navy-950 transition-colors hover:bg-slate-50 active:scale-[0.97] cursor-pointer"
              >
                Switch
              </button>
            </li>
          ))}
        </ul>
      )}
      {offers.length < others && <p className="text-[13px] leading-snug text-slate-500">Brands without every thickness in your load, or without enough stock, are left out.</p>}
    </section>
  );
}
