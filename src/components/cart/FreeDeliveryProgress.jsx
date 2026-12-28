import { rupees } from "../../utils/priceDisplay";

/** How far the cart is from free delivery. Nothing to say where delivery is free anyway, or already earned. */
export default function FreeDeliveryProgress({ delivery, fee, above, enabled }) {
  const left = above - delivery.otherSubtotal;
  if (!enabled || !(fee > 0) || !delivery.hasOtherVendors || !(left > 0)) return null;
  return (
    <div className="rounded-2xl bg-cement-50 p-4">
      <p className="text-sm text-navy-950 tabular-nums">Add <strong className="font-semibold">₹{rupees(left)}</strong> more for free delivery</p>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-cement-200" role="progressbar" aria-label="Progress to free delivery" aria-valuemin={0} aria-valuemax={above} aria-valuenow={delivery.otherSubtotal}>
        <div className="h-full rounded-full bg-brand-600 transition-[width] duration-300" style={{ width: `${(delivery.otherSubtotal / above) * 100}%` }} />
      </div>
    </div>
  );
}
