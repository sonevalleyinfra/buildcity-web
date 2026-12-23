import { Link } from "react-router-dom";
import { AlertIcon } from "../ui/Icons";
import { TMT_SHOP_PATH } from "../../config/marts";
import { rupees } from "../../utils/priceDisplay";

const ACTION = "inline-flex min-h-11 items-center text-[13px] font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-600";

/**
 * Why a TMT order can't be placed yet: what each shop's part still needs (docs/rules.md 6.7).
 * onMoveToCart: for a Buy Now item, which isn't in the cart and would be lost by going to look for more.
 */
export default function TmtMinimumNote({ shortfalls, minQty, onMoveToCart }) {
  if (!shortfalls.length) return null;
  return (
    <div role="status" className="space-y-2 rounded-2xl bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-inset ring-amber-600/20" data-testid="tmt-minimum">
      <p className="flex items-start gap-2 font-semibold tabular-nums">
        <AlertIcon className="mt-px h-[18px] w-[18px] shrink-0 text-amber-700" />
        TMT orders start at {rupees(minQty)} kg
      </p>
      {shortfalls.map((s) => (
        <div key={s.vendorId}>
          <p className="text-[13px] leading-snug tabular-nums">
            You have {rupees(s.kg)} kg{s.vendorName ? ` from ${s.vendorName}` : ""}. Add{" "}
            <strong className="font-semibold">{rupees(s.addKg)} kg</strong> more, in any brand or thickness.
          </p>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-amber-200/70"
            role="progressbar" aria-label="Progress to the minimum TMT order" aria-valuemin={0} aria-valuemax={minQty} aria-valuenow={s.kg}
          >
            <div className="h-full rounded-full bg-brand-500" style={{ width: `${(s.kg / minQty) * 100}%` }} />
          </div>
        </div>
      ))}
      {onMoveToCart ? (
        <button type="button" onClick={onMoveToCart} className={`${ACTION} cursor-pointer`}>Move to cart to add more</button>
      ) : (
        <Link to={TMT_SHOP_PATH} className={ACTION}>Add more TMT</Link>
      )}
    </div>
  );
}
