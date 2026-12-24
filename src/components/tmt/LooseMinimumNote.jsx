import { AlertIcon } from "../ui/Icons";
import { rupees } from "../../utils/priceDisplay";

/**
 * Why an order with sand or gitti can't be placed yet: each product needs its shop's minimum (docs/rules.md 7.3).
 * shortfalls: looseShort from priceCartItems. onAdd(shortfall): raises the quantity to the minimum, where the screen can.
 */
export default function LooseMinimumNote({ shortfalls, onAdd }) {
  if (!shortfalls.length) return null;
  return (
    <div role="status" className="space-y-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-inset ring-amber-600/20" data-testid="loose-minimum">
      {shortfalls.map((s) => (
        <div key={s.listingId}>
          <p className="flex items-start gap-2 font-semibold tabular-nums">
            <AlertIcon className="mt-px h-[18px] w-[18px] shrink-0 text-amber-700" />
            {s.name} starts at {rupees(s.minQty)} CFT
          </p>
          <p className="mt-1 text-[13px] leading-snug tabular-nums">
            You have {rupees(s.qty)} CFT{s.vendorName ? ` from ${s.vendorName}` : ""}. Add <strong className="font-semibold">{rupees(s.add)} CFT</strong> more.
          </p>
          {onAdd && (
            <button
              type="button" onClick={() => onAdd(s)}
              className="mt-1 inline-flex min-h-11 cursor-pointer items-center text-[13px] font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-600"
            >
              Make it {rupees(s.minQty)} CFT
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
