import CopyButton from "./CopyButton";
import SlideSheet from "../ui/SlideSheet";
import { dayText } from "../../utils/indiaDay";
import { rupees } from "../../utils/priceDisplay";

/** The coupons that can be used today, to copy or to remember for the cart */
export default function CouponsSheet({ open, onClose, coupons }) {
  return (
    <SlideSheet open={open} onClose={onClose} labelledBy="coupons-title">
      <h2 id="coupons-title" className="display pr-12 text-[26px] text-navy-950">Your coupons</h2>
      <p className="mt-1.5 text-sm text-slate-600">Enter one in the cart, or pick it there.</p>
      <ul className="mt-5 divide-y divide-cement-200 border-t-2 border-navy-950">
        {coupons.map((c) => (
          <li key={c.code} className="flex items-center gap-4 py-4 tabular-nums">
            <div className="min-w-0 flex-1 text-[13px] leading-snug text-slate-600">
              <p className="text-[15px] font-semibold text-navy-950">₹{rupees(c.discountAmount)} off</p>
              <p className="mt-0.5">{Number(c.minOrder) > 0 ? `From ₹${rupees(c.minOrder)} of material` : "On any order"}{c.expiryDate ? `, until ${dayText(c.expiryDate)}` : ""}</p>
              <p className="selectable-text mt-1 select-all text-sm font-semibold text-navy-950">{c.code}</p>
            </div>
            <CopyButton text={c.code} label={`Copy ${c.code}`} />
          </li>
        ))}
      </ul>
    </SlideSheet>
  );
}
