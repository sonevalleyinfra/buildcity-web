import BarEnd from "./BarEnd";
import useTmtMart from "./useTmtMart";
import RowLink from "../ui/RowLink";
import { TMT_SHOP_PATH } from "../../config/marts";
import { WorkIcon } from "../../data/works";
import { brandCount } from "../../utils/martListings";
import { countLabel, rupees } from "../../utils/priceDisplay";

// The job in the home price calculator that tells how much one needs of what this category sells
const WORK = { cement: "slab", sand: "slab", paints: "paint" };

/** What helps to choose in a category, above its products: TMT rates side by side, or how much to buy. slug: utils/categoryMarts.js */
export default function CategoryRow({ slug, className = "" }) {
  const { mart, listings, isOpen } = useTmtMart();
  if (slug === "steel") {
    if (!isOpen) return null;
    const brands = brandCount(listings);
    return (
      <RowLink to={TMT_SHOP_PATH} testId="compare-tmt" title="Compare TMT rates" icon={<BarEnd mm={28} active />} className={className}>
        {countLabel(brands, "brand")}{brands > 1 ? " side by side" : ""}, from {rupees(mart.minQty)} kg
      </RowLink>
    );
  }
  const work = WORK[slug];
  if (!work) return null;
  return (
    <RowLink to={`/calculator?work=${work}`} title="How much do you need?" icon={<WorkIcon work={work} className="h-9 w-9" />} className={className}>
      {work === "paint" ? "Give the size of your room" : "Give the size of your slab or wall"}
    </RowLink>
  );
}
