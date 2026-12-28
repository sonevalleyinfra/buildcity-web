import { rupees } from "../../utils/priceDisplay";

function Row({ label, note, value, good }) {
  return (
    <div className={`flex justify-between gap-4 ${good ? "text-emerald-700" : "text-slate-600"}`}>
      <dt className="min-w-0">
        {label}
        {note && <span className="block text-[13px] text-slate-600">{note}</span>}
      </dt>
      <dd className={`shrink-0 font-medium ${good ? "" : "text-navy-950"}`}>{value}</dd>
    </div>
  );
}

/**
 * How the total comes about, the same in the cart and at checkout.
 * delivery: from cartDelivery(); fee: the district's charge for one shop; coupon: { code, amount }; wallet: rupees.
 */
export default function Bill({ mrpTotal, goods, coupon, wallet = 0, delivery, fee, total }) {
  const offMrp = Math.round((mrpTotal - goods) * 100) / 100;
  const waived = delivery.isFree && delivery.hasOtherVendors ? fee * delivery.otherShops : 0;
  const saved = Math.max(0, offMrp) + (coupon?.amount || 0) + wallet + waived;
  return (
    <div>
      <dl className="space-y-2.5 text-[15px] leading-snug tabular-nums">
        <Row label={offMrp > 0 ? "Total MRP" : "Material"} value={`₹${rupees(offMrp > 0 ? mrpTotal : goods)}`} />
        {offMrp > 0 && <Row good label="Discount on MRP" value={`− ₹${rupees(offMrp)}`} />}
        {coupon?.amount > 0 && <Row good label={`Coupon ${coupon.code}`} value={`− ₹${rupees(coupon.amount)}`} />}
        {wallet > 0 && <Row good label="Wallet" value={`− ₹${rupees(wallet)}`} />}
        <Row
          label="Delivery" good={delivery.charge === 0} value={delivery.charge === 0 ? "Free" : `₹${rupees(delivery.charge)}`}
          note={
            waived > 0 ? `₹${rupees(waived)} taken off${delivery.tmtCharge > 0 ? " for your other materials" : ""}`
            : delivery.otherShops > 1 && delivery.otherCharge > 0 ? `₹${rupees(fee)} for each of ${delivery.otherShops} shops`
            : ""
          }
        />
        <div className="flex items-baseline justify-between gap-4 border-t-2 border-navy-950 pt-3 text-navy-950">
          <dt className="text-base font-semibold">Total</dt>
          <dd className="rate text-[28px]">₹{rupees(total)}</dd>
        </div>
      </dl>
      {saved > 0 && <p className="mt-2 text-sm font-medium text-emerald-700 tabular-nums">You save ₹{rupees(saved)} on this order</p>}
    </div>
  );
}
