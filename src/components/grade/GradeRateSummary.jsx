import { sellableGrades } from "../../utils/gradePricing";
import { discountPercent, rupees } from "../../utils/priceDisplay";

export default function GradeRateSummary({ gradeRates, unit }) {
  const rows = sellableGrades(gradeRates);
  if (rows.length === 0) return <p className="text-sm text-amber-700">No grades on sale</p>;
  return (
    <div className="space-y-0.5 text-[13px] tabular-nums text-slate-600">
      <p className="text-xs font-medium text-slate-500">Per {unit || "unit"}</p>
      <p className="flex flex-wrap gap-x-2.5 gap-y-0.5">
        {rows.map((g) => {
          const off = discountPercent(g.price, g.mrp);
          return (
            <span key={g.grade} className="whitespace-nowrap">
              <span className="font-semibold text-navy-950">{g.grade}:</span> ₹{rupees(g.price)}
              {off > 0 && <span className="text-slate-400"> ({off}% off)</span>}
            </span>
          );
        })}
      </p>
    </div>
  );
}
