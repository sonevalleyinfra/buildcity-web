import { sellableTins, tinLabel } from "../../utils/paintPricing";
import { rupees } from "../../utils/priceDisplay";

// A shop's price for each tin at a glance, for approval screens and lists
export default function PaintRateSummary({ paint }) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[13px] font-normal text-slate-600 tabular-nums" data-testid="paint-rate-summary">
      {sellableTins(paint).map((s) => (
        <li key={s.ml} className="whitespace-nowrap">
          {tinLabel(s.ml)} <strong className="font-semibold text-navy-950">₹{rupees(s.price)}</strong>
          {s.mrp > s.price && <s className="ml-1 text-slate-500">₹{rupees(s.mrp)}</s>}
        </li>
      ))}
    </ul>
  );
}
