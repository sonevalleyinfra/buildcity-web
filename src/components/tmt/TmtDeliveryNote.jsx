import { TruckIcon } from "../ui/Icons";
import { rupees } from "../../utils/priceDisplay";

/** Delivery per vendor in the cart and at checkout for TMT and for sand and gitti, and what would make it cheaper */
export default function TmtDeliveryNote({ vendors }) {
  if (!vendors.length) return null;
  return (
    <div className="space-y-2" data-testid="tmt-delivery">
      {vendors.map((v) => {
        const what = v.loose ? "sand and gitti" : "TMT";
        const unit = v.loose ? "CFT" : "kg";
        return (
          <div
            key={`${v.vendorId}-${what}`}
            className={`rounded-2xl p-4 text-sm ${v.charge === 0 ? "bg-emerald-50 text-emerald-950 ring-1 ring-inset ring-emerald-600/15" : "bg-white text-slate-700 ring-1 ring-slate-200/80"}`}
          >
            <p className="flex items-start gap-2 font-semibold">
              <TruckIcon className={`mt-px h-[18px] w-[18px] shrink-0 ${v.charge === 0 ? "text-emerald-700" : "text-slate-500"}`} />
              <span className="tabular-nums">
                {v.charge === 0 ? `Free ${what} delivery` : `${v.loose ? "Sand and gitti" : "TMT"} delivery ₹${rupees(v.charge)}`}
                <span className="block text-[13px] font-normal text-slate-600">
                  {rupees(v.kg)} {unit}{v.vendorName ? ` from ${v.vendorName}` : ""}
                </span>
              </span>
            </p>
            {v.next && (
              <p className="mt-2 text-[13px] tabular-nums">
                Add <strong className="font-semibold text-navy-950">{rupees(v.next.addKg)} {unit}</strong> more {v.loose ? "" : "TMT "}
                {v.next.charge === 0 ? "for free delivery." : `to bring delivery down to ₹${rupees(v.next.charge)}.`}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
