import { CheckIcon } from "../ui/Icons";
import { rupees } from "../../utils/priceDisplay";

const BUTTON =
  "inline-flex h-12 shrink-0 cursor-pointer select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-[15px] font-semibold transition-colors active:scale-[0.98] disabled:cursor-not-allowed disabled:border-transparent disabled:bg-cement-100 disabled:text-slate-500 max-[359px]:px-2.5 max-[359px]:text-sm lg:min-w-40";

/** main: the only button in the bar, so it carries the colour */
export function AddToCartButton({ justAdded, main = false, className = "", ...props }) {
  const look = justAdded
    ? "border border-emerald-600 bg-emerald-50 text-emerald-700"
    : main
    ? "bg-brand-600 text-white hover:bg-brand-700"
    : "border border-brand-600 bg-white text-brand-700 hover:bg-brand-50";
  return (
    <button type="button" className={`${BUTTON} ${look} ${className}`} {...props}>
      {justAdded && <CheckIcon className="h-4 w-4" strokeWidth={2.4} />}
      {justAdded ? "Added to Cart" : "Add to Cart"}
    </button>
  );
}

export function MainButton({ className = "", ...props }) {
  return <button type="button" className={`${BUTTON} bg-brand-600 text-white hover:bg-brand-700 ${className}`} {...props} />;
}

/**
 * What the choice costs and the buttons to buy it. On phones it stays at the bottom of the screen, where other pages have
 * the tab bar; on computers it sits under the choices. inline: in a sheet, where it always sits under the choices.
 * was: the total at MRP, when that is more.
 */
export default function BuyBar({ total, was = 0, note, testId, inline = false, children }) {
  return (
    <div
      className={
        inline
          ? ""
          : "fixed inset-x-0 bottom-0 z-30 border-t border-cement-200 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 max-lg:m-0! lg:static lg:border-0 lg:p-0"
      }
    >
      <div className="mx-auto flex max-w-6xl items-center gap-2">
        {total !== undefined && (
          <div className="mr-1 min-w-0 flex-1 tabular-nums" data-testid={testId} aria-live="polite">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="rate text-[24px] text-navy-950 max-[359px]:text-[20px] lg:text-[32px]">₹{rupees(total)}</span>
              {was > total && <s className="hidden text-sm text-slate-500 sm:inline">₹{rupees(was)}</s>}
            </p>
            <p className="mt-0.5 text-xs leading-tight text-slate-600 lg:text-[13px]">{note}</p>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
