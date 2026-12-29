import { useId, useState } from "react";
import { CheckIcon } from "../ui/Icons";
import { couponShort } from "../../utils/couponCheck";
import { rupees } from "../../utils/priceDisplay";

const SHOWN = 2;

/**
 * The coupon of the cart, in the cart and at checkout. With no offers there is nothing to enter, so it stays away.
 * offers: the live coupons; applied: the one in use, worth `discount`; goods: the material's cost, which decides what can be used.
 * onApply(code) returns what is wrong with it, or ""; message: why a coupon was taken off by itself.
 */
export default function CouponBox({ offers, applied, discount, goods, message, onApply, onRemove }) {
  const id = useId();
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState("");
  const [showAll, setShowAll] = useState(false);
  if (offers.length === 0 && !applied && !message) return null;

  const apply = (wanted) => {
    const wrong = onApply(wanted);
    setProblem(wrong);
    if (!wrong) setCode("");
  };
  const text = problem || message;

  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="text-[15px] font-semibold text-navy-950">Coupon</h2>
      {applied ? (
        <div className="bc-fade-in mt-2.5 flex items-center gap-3 rounded-xl bg-emerald-50 py-2 pl-3.5 pr-2">
          <CheckIcon className="h-5 w-5 shrink-0 text-emerald-700" strokeWidth={2.4} />
          <p className="min-w-0 flex-1 text-sm leading-snug text-emerald-900 tabular-nums">
            <span className="block truncate font-semibold">{applied.code} applied</span>
            You save ₹{rupees(discount)}
          </p>
          <button type="button" onClick={onRemove} className="h-11 shrink-0 cursor-pointer rounded-lg px-3 text-sm font-semibold text-emerald-900 transition-colors hover:bg-emerald-100">Remove</button>
        </div>
      ) : (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              apply(code);
            }}
            className="mt-2.5 flex gap-2"
          >
            <input
              type="text" value={code} placeholder="Enter coupon code" aria-label="Coupon code" autoComplete="off" autoCapitalize="characters" maxLength={30}
              aria-invalid={Boolean(problem) || undefined} aria-describedby={text ? `${id}-text` : undefined}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                setProblem("");
              }}
              className="h-12 min-w-0 flex-1 rounded-xl border border-cement-200 bg-white px-3.5 text-base font-medium uppercase text-navy-950 outline-none transition-[border-color,box-shadow] placeholder:font-normal placeholder:normal-case placeholder:text-slate-500 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"
            />
            <button type="submit" className="h-12 shrink-0 cursor-pointer rounded-xl bg-white px-5 text-sm font-semibold text-navy-950 ring-1 ring-inset ring-cement-200 transition-colors hover:bg-cement-100 active:scale-[0.98]">Apply</button>
          </form>
          {text && <p id={`${id}-text`} role="alert" className="mt-2 text-sm leading-snug text-rose-700">{text}</p>}
          {offers.length > 0 && (
            <ul className="mt-1 divide-y divide-cement-200">
              {(showAll ? offers : offers.slice(0, SHOWN)).map((offer) => {
                const short = couponShort(offer, goods);
                return (
                  <li key={offer.code} className="flex items-center gap-3 py-2.5">
                    <p className="min-w-0 flex-1 text-[13px] leading-snug text-slate-600 tabular-nums">
                      <span className="block text-sm text-navy-950"><span className="font-semibold">{offer.code}</span>, ₹{rupees(offer.discountAmount)} off</span>
                      {short > 0 ? `Add ₹${rupees(short)} more to use it` : offer.title}
                    </p>
                    {short === 0 && (
                      <button type="button" onClick={() => apply(offer.code)} aria-label={`Apply ${offer.code}`} className="h-11 shrink-0 cursor-pointer rounded-lg px-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50">Apply</button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {offers.length > SHOWN && !showAll && (
            <button type="button" onClick={() => setShowAll(true)} className="h-11 cursor-pointer text-sm font-semibold text-brand-700 hover:text-brand-600">Show all {offers.length} offers</button>
          )}
        </>
      )}
    </section>
  );
}
