import { TruckIcon } from "../ui/Icons";
import { rupees } from "../../utils/priceDisplay";

/**
 * What one shop brings: its goods (children), how its delivery is charged, and with several shops what to pay it.
 * load: from shopLoads(). showCash: there are other shops, so this one's part of the money is said here.
 */
export default function ShopLoad({ load, showCash, as: Title = "h2", children }) {
  const { shop, delivery, notes, off, total } = load;
  return (
    <section aria-label={shop ? `From ${shop}` : "Your order"} className="border-t-2 border-navy-950 pt-3">
      <Title className="text-sm text-slate-600">
        From <span className="font-semibold text-navy-950">{shop || "a local shop"}</span>
      </Title>
      {children}
      <div className="flex items-start gap-3 border-t border-cement-200 pb-1 pt-3 text-sm" data-testid={notes.length > 0 ? "tmt-delivery" : undefined}>
        <TruckIcon className="mt-px h-[18px] w-[18px] shrink-0 text-slate-600" />
        <div className="min-w-0 flex-1 space-y-1 leading-snug tabular-nums">
          {notes.length === 0 && <p className={delivery === 0 ? "font-medium text-emerald-700" : "text-navy-950"}>{delivery === 0 ? "Free delivery" : `Delivery ₹${rupees(delivery)}`}</p>}
          {notes.map((note) => (
            <div key={note.key}>
              <p className={note.free ? "font-medium text-emerald-700" : "text-navy-950"}>{note.text}</p>
              {note.next && <p className="text-[13px] text-slate-600">{note.next}</p>}
            </div>
          ))}
        </div>
        {showCash && (
          <p className="shrink-0 text-right leading-snug text-slate-600 tabular-nums">
            Pay this shop <span className="block text-[15px] font-semibold text-navy-950">₹{rupees(total)}</span>
            {off > 0 && <span className="block text-[13px] text-emerald-700">₹{rupees(off)} off</span>}
          </p>
        )}
      </div>
    </section>
  );
}
