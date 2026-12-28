import { useId } from "react";
import SlideSheet from "../ui/SlideSheet";
import { cldImage } from "../../utils/cloudinary";
import { rupees } from "../../utils/priceDisplay";
import { cleanProductImage } from "../../utils/productImage";

/** Every product for one need, with what that quantity costs of it. The cheapest that has enough is first. */
export default function OfferSheet({ open, title, offers, chosenId, onChoose, onClose }) {
  const titleId = useId();
  return (
    <SlideSheet open={open} onClose={onClose} backdropCloses labelledBy={titleId}>
      <h2 id={titleId} className="display pr-12 text-[24px] text-navy-950">{title}</h2>
      <p className="mt-1 text-sm text-slate-600">What this quantity costs of each.</p>
      <ul className="-mx-2 mt-3">
        {offers.map((offer) => {
          const on = offer.product.id === chosenId;
          return (
            <li key={offer.product.id}>
              <button
                type="button" onClick={() => onChoose(offer.product.id)} aria-pressed={on}
                className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl p-2 text-left transition-colors ${on ? "bg-brand-50" : "hover:bg-cement-50"}`}
              >
                <span className="block h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-cement-100">
                  <img src={cldImage(cleanProductImage(offer.product), 160)} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain mix-blend-multiply" />
                </span>
                <span className="min-w-0 flex-1 text-sm leading-snug">
                  <span className="line-clamp-2 font-medium text-navy-950">{offer.product.name}</span>
                  <span className="mt-0.5 block text-[13px] text-slate-600 tabular-nums">{offer.buy}</span>
                  {offer.short && <span className="block text-[13px] text-amber-800 tabular-nums">{offer.note}</span>}
                </span>
                <span className="rate shrink-0 pr-1 text-[22px] text-navy-950">₹{rupees(Math.round(offer.cost))}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </SlideSheet>
  );
}
