import { useMemo } from "react";
import { Link } from "react-router-dom";
import ProductPhoto from "./ui/ProductPhoto";
import SectionHeader from "./ui/SectionHeader";
import { useStorefront } from "../context/AdminContext";
import { useRegion } from "../context/RegionContext";
import { categoryGroups } from "../utils/browse";
import { CATEGORY_MARTS, martProducts } from "../utils/categoryMarts";
import { countLabel } from "../utils/priceDisplay";

const PICTURE = "absolute -bottom-2 -right-2 h-[68px] w-[68px] object-contain mix-blend-multiply transition-transform duration-300 ease-out group-hover:scale-105 min-[360px]:h-[84px] min-[360px]:w-[84px] lg:h-28 lg:w-28";
// Shown until the products are in, when nothing is known to be missing
const MAIN = CATEGORY_MARTS.slice(0, 4).map((m) => ({ key: m.slug, name: m.name, img: m.img, to: `/mart/${m.slug}`, products: [] }));

const listOf = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]);

/** The categories no shop here sells yet, in one line. Nothing until the products are in, or when none is missing. */
export function ComingSoon() {
  const { products } = useStorefront();
  const { region } = useRegion();
  const soon = useMemo(() => CATEGORY_MARTS.filter((m) => martProducts(products, region, m.slug).length === 0), [products, region]);
  if (soon.length === 0 || soon.length === CATEGORY_MARTS.length) return null;
  // "tiles & sanitary" stays in one piece at the end of a line
  const names = soon.map((m) => m.name.toLowerCase().replace("tmt", "TMT").replaceAll(" ", "\u00a0"));
  return <p className="text-balance text-[13px] leading-snug text-slate-600 lg:text-sm">Coming soon: {listOf(names)}.</p>;
}

/** The categories on the landing page and on Search. Each one on sale here opens its mart; the rest are named in one line. */
export default function ShopByCategory({ heading = <SectionHeader title="Shop by category" linkTo="/categories" /> }) {
  const { products, productsLoading, catalogFailed } = useStorefront();
  const { region } = useRegion();
  const open = useMemo(() => categoryGroups(products, region), [products, region]);
  const isKnown = open.length > 0 || !(productsLoading || catalogFailed);
  if (isKnown && open.length === 0) return null;

  return (
    <section className="space-y-3.5" data-testid="shop-by-category">
      {heading}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:gap-4">
        {(isKnown ? open : MAIN).map((c) => (
          <Link
            key={c.key}
            to={c.to}
            className="group relative flex h-[108px] min-w-0 select-none flex-col overflow-hidden rounded-2xl bg-cement-100 px-3.5 py-3 transition-colors hover:bg-cement-200 active:scale-[0.99] lg:h-32 lg:px-4 lg:py-3.5"
          >
            {c.img ? <img src={c.img} alt="" width="240" height="240" className={PICTURE} /> : <ProductPhoto product={c.products[0]} widths={[160, 240]} sizes="112px" className={PICTURE} />}
            <span className="display relative max-w-[8.5rem] font-anek text-[19px] text-navy-950 lg:text-[21px]">{c.name}</span>{" "}
            {isKnown && <span className="relative mt-1 text-xs text-slate-600 tabular-nums lg:text-[13px]">{countLabel(c.products.length, "product")}</span>}
          </Link>
        ))}
      </div>
      {/* Until then the line's place is kept, so that nothing below it jumps */}
      {isKnown ? <ComingSoon /> : <div className="h-9 sm:h-[18px] lg:h-5" />}
    </section>
  );
}
