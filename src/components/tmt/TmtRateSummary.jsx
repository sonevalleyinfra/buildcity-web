import { isLoose, sizeText, unitWord } from "../../utils/steelPricing";
import { rupees } from "../../utils/priceDisplay";

// A vendor's rates by size at a glance (TMT, or sand and gitti), for approval screens and vendor lists
export default function TmtRateSummary({ tmt, showTerms = true }) {
  const unit = unitWord(tmt.sellBy);
  const onSale = tmt.sizes.filter((s) => s.active);
  if (onSale.length === 0) return <p className="text-xs font-semibold text-amber-700">Rates not set yet</p>;
  const { limitKg, below, above } = tmt.delivery;
  const charge = (n) => (Number(n) > 0 ? `₹${rupees(n)}` : "free");
  return (
    <div className="text-xs font-normal text-slate-600 tabular-nums" data-testid="tmt-rate-summary">
      <ul className="flex flex-wrap gap-x-3 gap-y-1">
        {onSale.map((s) => (
          <li key={s.mm} className="whitespace-nowrap">
            {sizeText(tmt.sellBy, s.mm)} <strong className="font-semibold text-navy-950">₹{rupees(s.rate)}</strong>/{unit}
          </li>
        ))}
      </ul>
      {showTerms && (
        <p className="mt-1 text-[11px] text-slate-500">
          {isLoose(tmt) && `Minimum ${rupees(tmt.minQty)} ${unit}. `}
          {tmt.slabs.length > 0 && `Bulk: ${tmt.slabs.map((s) => `${rupees(s.minKg)} ${unit}+ ${s.pct}% off`).join(", ")}. `}
          Delivery: {charge(below)} under {rupees(limitKg)} {unit}, {charge(above)} from {rupees(limitKg)} {unit}.
        </p>
      )}
    </div>
  );
}
