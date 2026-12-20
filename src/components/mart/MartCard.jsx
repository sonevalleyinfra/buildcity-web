import { Link } from "react-router-dom";
import { ChevronRightIcon } from "../ui/Icons";
import BarEnd from "./BarEnd";
import useTmtMart from "./useTmtMart";
import { MARTS, TMT_SHOP_PATH } from "../../config/marts";
import { countLabel, rupees } from "../../utils/priceDisplay";
import { brandCount, sizesOf } from "../../utils/martListings";

/** The way into TMT Mart. Shows nothing while the mart is off or the district has no TMT on sale. */
export default function MartCard() {
  const { mart, listings, isOpen } = useTmtMart();
  if (!isOpen) return null;
  const sizes = sizesOf(listings);
  const brands = brandCount(listings);
  return (
    <Link
      to={TMT_SHOP_PATH} data-testid="mart-card"
      className="group flex items-center gap-4 rounded-2xl bg-navy-950 p-4 text-white transition-colors hover:bg-navy-900 active:scale-[0.99] sm:p-5"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-semibold leading-tight tracking-tight sm:text-xl">{MARTS.tmt.name}</span>
        <span className="mt-1 block text-[13px] leading-snug text-slate-300 tabular-nums sm:text-sm">
          {brands > 1 ? `Compare ${countLabel(brands, "brand")} and mix them` : "See every thickness and mix them"} in one load from {rupees(mart.minQty)} kg
        </span>
      </span>
      <span className="hidden shrink-0 items-end gap-1.5 min-[400px]:flex">{sizes.slice(0, 5).map((mm) => <BarEnd key={mm} mm={mm} />)}</span>
      <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-300 transition-transform duration-200 group-hover:translate-x-0.5" />
    </Link>
  );
}
