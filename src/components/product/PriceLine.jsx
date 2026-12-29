import { discountPercent, rupees } from "../../utils/priceDisplay";

/** The price of one unit, and what it saves on MRP. from: other sizes or packs cost more. */
export default function PriceLine({ price, mrp = 0, unit, from = false, children }) {
  const off = discountPercent(price, mrp);
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-2">
        {from && <span className="text-[15px] text-slate-600">From</span>}
        <span className="rate text-[42px] text-navy-950 lg:text-[52px]">₹{rupees(price)}</span>
        <span className="text-[15px] text-slate-600">/ {unit}</span>
      </p>
      {off > 0 && (
        <p className="mt-1.5 text-sm text-slate-600 tabular-nums">
          <span className="font-semibold text-emerald-700">{off}% off</span> on MRP <s>₹{rupees(mrp)}</s>
        </p>
      )}
      {children}
    </div>
  );
}
