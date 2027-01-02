// The parts of a listing's row that the shop, the district rep and the admin see alike
import { cx } from "../../pages/vendor/ui/format";
import { priceUnit } from "../../utils/cardFacts";
import { discountPercent, rupees } from "../../utils/priceDisplay";
import { savedPacks, unitCount } from "../../utils/productPacks";
import { formatQty, isLoose } from "../../utils/steelPricing";
import GradeRateSummary from "../grade/GradeRateSummary";
import PaintRateSummary from "../paint/PaintRateSummary";
import TmtRateSummary from "../tmt/TmtRateSummary";
import { AlertIcon } from "../ui/Icons";

export function ProductThumb({ src, fallback, alt, className = "h-12 w-12" }) {
  return (
    <img
      src={src} alt={alt} loading="lazy" decoding="async"
      onError={(e) => {
        e.currentTarget.onerror = null;
        e.currentTarget.src = fallback;
      }}
      className={cx("shrink-0 rounded-xl border border-slate-100 bg-cement-50 object-cover", className)}
    />
  );
}

export function ProductRowSkeleton() {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <div className="vd-skeleton h-12 w-12 shrink-0 rounded-xl" />
      <div className="flex-1 space-y-2">
        <div className="vd-skeleton h-3.5 w-2/3 rounded" />
        <div className="vd-skeleton h-3 w-1/3 rounded" />
      </div>
    </div>
  );
}

/** Everything a customer can pay for this listing: the price and packs, the tins, or the rate of each thickness */
export function ListingPrice({ listing, suggested = 0 }) {
  if (listing.tmt) return <TmtRateSummary tmt={listing.tmt} />;
  if (listing.paint) return <PaintRateSummary paint={listing.paint} />;
  if (listing.gradeRates) return <GradeRateSummary gradeRates={listing.gradeRates} unit={listing.unit} />;
  const off = discountPercent(listing.price, listing.mrp);
  const packs = savedPacks(listing);
  return (
    <div className="text-[13px] tabular-nums text-slate-600">
      <p>
        <span className="text-[15px] font-semibold text-navy-950">₹{rupees(listing.price)}</span> / {priceUnit(listing)}
        {off > 0 && <span className="ml-2 whitespace-nowrap">MRP ₹{rupees(listing.mrp)}, {off}% off</span>}
      </p>
      {packs.length > 0 && (
        <p className="mt-0.5 flex flex-wrap gap-x-2">
          {packs.map((pack, i) => <span key={pack.qty} className="whitespace-nowrap">{unitCount(pack.qty, listing.unit)} ₹{rupees(pack.price)}{i < packs.length - 1 && ","}</span>)}
        </p>
      )}
      {suggested > 0 && <p className="mt-0.5">Suggested ₹{rupees(suggested)}</p>}
    </div>
  );
}

export function stockText({ stockQty, tmt, paint, unit }) {
  if (isLoose(tmt)) return "Supplied to order";
  const n = Number(stockQty) || 0;
  if (n === 0) return "Sold out";
  return `${tmt ? formatQty(tmt.sellBy, n) : paint ? `${n.toLocaleString("en-IN")} litres` : unitCount(n, unit)} in stock`;
}

/** What is wrong with a listing, one line each */
export function Doubts({ texts }) {
  return texts.map((text) => (
    <p key={text} className="mt-1.5 flex items-start gap-1.5 text-[13px] font-medium leading-snug text-amber-800">
      <AlertIcon className="mt-px h-4 w-4 shrink-0" />
      {text}
    </p>
  ));
}
