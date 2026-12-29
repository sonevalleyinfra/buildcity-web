// The parts of an order's card that the shop, the district rep and the admin see alike. view: getOrderView(order)
import { mapsUrl } from "../../pages/vendor/orderView";
import { inr } from "../../pages/vendor/ui/format";
import { MapPinIcon, PhoneIcon } from "../../pages/vendor/ui/icons";
import { Button } from "../../pages/vendor/ui/primitives";
import { returnedItemText } from "../../utils/orderActions";

export const telLink = (phone) => `tel:+91${String(phone).replace(/\D/g, "").slice(-10)}`;

/** Where the goods go, with a link to the map. note: what to add behind the address */
export function DeliveryAddress({ party, note = "" }) {
  const address = [party.street, [party.city, party.pincode].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return (
    <div className="flex items-start gap-2 text-sm leading-snug text-slate-700">
      <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
      <p className="min-w-0 flex-1 break-words">{address || "No address on this order"}{note}</p>
      {party.street && <a href={mapsUrl(party)} target="_blank" rel="noopener noreferrer" className="-my-2.5 flex min-h-10 shrink-0 items-center pl-3 text-[13px] font-semibold text-brand-700 hover:underline">Map</a>}
    </div>
  );
}

export function ItemRows({ items }) {
  return (
    <ul className="space-y-1">
      {items.map((it) => (
        <li key={it.key} className="flex items-baseline justify-between gap-3 text-sm text-navy-950">
          <span className="min-w-0 break-words">
            <span className="font-semibold tabular-nums">{it.qtyText || `${it.qty} ×`}</span> {it.name}
            {it.colour && <span className="mt-0.5 block font-semibold">Colour: {it.colour}</span>}
          </span>
          <span className="shrink-0 tabular-nums">{inr(it.lineTotal)}</span>
        </li>
      ))}
    </ul>
  );
}

function BillLine({ label, children }) {
  return <p className="flex justify-between gap-3 text-sm text-slate-600"><span>{label}</span><span className="shrink-0 tabular-nums">{children}</span></p>;
}

/** From the goods to what the customer pays. total: the words for the last line */
export function Bill({ view, total }) {
  return (
    <div className="space-y-1">
      <BillLine label="Delivery">{view.deliveryFee > 0 ? inr(view.deliveryFee) : "Free"}</BillLine>
      {view.discountAmount > 0 && <BillLine label={`Coupon ${view.couponCode || ""}`}>−{inr(view.discountAmount)}</BillLine>}
      {view.walletDiscount > 0 && <BillLine label="Paid from the wallet">−{inr(view.walletDiscount)}</BillLine>}
      <p className="flex justify-between gap-3 text-sm font-semibold text-navy-950"><span>{total}</span><span className="shrink-0 tabular-nums">{inr(view.grandTotal)}</span></p>
    </div>
  );
}

export function ReturnNotes({ returns }) {
  return returns.map((ret) => (
    <p key={ret.id} className="mt-3 rounded-xl bg-cement-50 px-3 py-2.5 text-[13px] leading-snug text-slate-700">
      <span className="font-semibold text-navy-950">Came back:</span> {(ret.returnItems || []).map(returnedItemText).join(", ")}
      {ret.netRefundCash !== null && <>. Cash refund: {inr(Number(ret.netRefundCash))}</>}
    </p>
  ));
}

export function CallButton({ party }) {
  if (!party.phone) return null;
  return (
    <Button as="a" variant="secondary" href={telLink(party.phone)} aria-label={`Call ${party.name}`} className="shrink-0">
      <PhoneIcon className="h-4 w-4" />
      Call
    </Button>
  );
}
