import { Link } from "react-router-dom";
import ColourDot from "../paint/ColourDot";
import { AlertIcon, TrashIcon } from "../ui/Icons";
import { cldImage } from "../../utils/cloudinary";
import { splitColour } from "../../utils/paintCart";
import { rupees } from "../../utils/priceDisplay";
import { cleanProductImage } from "../../utils/productImage";

const inPaise = (n) => Math.round(n * 100) / 100;

/**
 * One line of the cart. children: the control that changes its quantity.
 * notes: small lines under the name; warning: something to look at; unavailable: why it can't be ordered, "" when it can.
 */
export default function CartLine({ item, to, mrp, notes, warning, unavailable, onRemove, children }) {
  const cost = inPaise(item.price * item.qty);
  const before = inPaise(mrp * item.qty);
  const { name, colour } = splitColour(item.name);
  return (
    <li className="flex gap-3.5 py-4 sm:gap-4">
      <Link to={to} tabIndex={-1} aria-hidden="true" className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-cement-100 sm:h-24 sm:w-24">
        <img
          src={cldImage(cleanProductImage(item), 240)} alt="" loading="lazy" decoding="async"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = cleanProductImage(null, item.categoryName || item.category, item.name);
          }}
          className={`h-full w-full object-cover ${unavailable ? "opacity-50 grayscale" : ""}`}
        />
        <ColourDot hex={item.colorHex} />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <Link to={to} className="min-w-0 flex-1 break-words text-[15px] font-semibold leading-snug text-navy-950 hover:text-brand-700">{name}</Link>
          <button
            type="button" onClick={onRemove} aria-label={`Remove ${item.name}`}
            className="-mb-3 -mr-2.5 -mt-2.5 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700"
          >
            <TrashIcon className="h-[18px] w-[18px]" />
          </button>
        </div>
        {colour && <p className="mt-0.5 break-words text-[13px] font-medium leading-snug text-navy-950">Colour: {colour}</p>}
        {!unavailable && notes?.filter(Boolean).map((note) => (
          <p key={note.text} className={`mt-0.5 text-[13px] leading-snug tabular-nums ${note.good ? "font-medium text-emerald-700" : "text-slate-600"}`}>{note.text}</p>
        ))}
        {unavailable ? (
          <p className="mt-1 flex items-start gap-1.5 text-[13px] font-medium leading-snug text-rose-700"><AlertIcon className="mt-px h-4 w-4 shrink-0" /> {unavailable}</p>
        ) : (
          warning && <p className="mt-1 text-[13px] font-medium leading-snug text-amber-800 tabular-nums">{warning}</p>
        )}
        {!unavailable && (
          <div className="mt-3 flex flex-wrap items-end justify-between gap-x-3 gap-y-2.5">
            {children}
            <p className="ml-auto shrink-0 text-right leading-none tabular-nums">
              <span className="rate block text-[21px] text-navy-950">₹{rupees(cost)}</span>
              {before > cost && <s className="mt-1 block text-[13px] text-slate-500">₹{rupees(before)}</s>}
            </p>
          </div>
        )}
      </div>
    </li>
  );
}
