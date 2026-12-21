import BarEnd from "./BarEnd";
import BrandMark from "./BrandMark";
import MartEntryCard from "./MartEntryCard";
import useTmtMart from "./useTmtMart";
import { MARTS, TMT_SHOP_PATH } from "../../config/marts";
import { countLabel, rupees } from "../../utils/priceDisplay";
import { findSize, round2 } from "../../utils/steelPricing";
import { brandCount, compareBrands, onePerBrand, sizesOf } from "../../utils/martListings";

const BRANDS_SHOWN = 3;
const SIZES_SHOWN = 4;

/** The way into TMT Mart. Shows nothing while the mart is off or the district has no TMT on sale. */
export default function MartCard() {
  const { mart, listings, region, isOpen } = useTmtMart();
  if (!isOpen) return null;
  const sizes = sizesOf(listings);
  const mm = sizes.includes(12) ? 12 : sizes[0];
  const brands = brandCount(listings);
  // The cheapest brands a customer can order now, ranked in the most common thickness; a brand two shops sell shows once
  const offers = onePerBrand(compareBrands(listings, mm, mart.minQty).filter((o) => !o.soldOut));
  const perKg = (product, size) => {
    const s = findSize(product.tmt, size);
    if (!s) return null;
    return `₹${rupees(product.tmt.sellBy === "PIECE" ? round2(s.rate / s.kgPerBar) : s.rate)}`;
  };
  const rows = offers.slice(0, BRANDS_SHOWN).map((o, i) => ({
    id: o.product.id,
    mark: (className) => <BrandMark product={o.product} className={className} />,
    name: o.product.name,
    note: i === 0 && offers.length > 1 ? `Lowest in ${mm} mm` : null,
    values: Object.fromEntries(sizes.map((size) => [size, perKg(o.product, size)])),
  }));
  return (
    <MartEntryCard
      to={TMT_SHOP_PATH} testId="mart-card" title={MARTS.tmt.name} action="Compare rates"
      pitch={`${brands > 1 ? `Compare ${countLabel(brands, "brand")} side by side and mix them` : "See every thickness and mix them"} in one load from ${rupees(mart.minQty)} kg.`}
      shortPitch={brands > 1 ? `Compare ${countLabel(brands, "brand")}, mix them from ${rupees(mart.minQty)} kg` : `Mix thicknesses from ${rupees(mart.minQty)} kg`}
      boardLabel={`${region?.name || "Your district"}, ₹ per kg`}
      chipsLabel={`Lowest ${mm} mm rates per kg`}
      columns={sizes.slice(0, SIZES_SHOWN).concat(sizes.indexOf(mm) >= SIZES_SHOWN ? [mm] : []).map((size) => ({ key: size, label: `${size} mm`, head: <BarEnd mm={size} active={size === mm} /> }))}
      primary={mm}
      rows={rows}
      more={offers.length > BRANDS_SHOWN ? countLabel(offers.length - BRANDS_SHOWN, "more brand") : null}
      moreShort={offers.length > BRANDS_SHOWN ? `+${offers.length - BRANDS_SHOWN} more` : null}
    />
  );
}
