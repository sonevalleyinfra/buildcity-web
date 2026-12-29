import { useMemo } from "react";
import { Link } from "react-router-dom";
import SectionTitle from "./SectionTitle";
import ProductPhoto from "../ui/ProductPhoto";
import { useStorefront } from "../../context/AdminContext";
import { useRegion } from "../../context/RegionContext";
import { categoryGroups } from "../../utils/browse";
import { CATEGORY_MARTS } from "../../utils/categoryMarts";
import { countLabel } from "../../utils/priceDisplay";

const PER_ROW = 8; // two rows on a phone
const PICTURE = "h-14 w-14 object-contain transition-transform duration-200 group-hover:scale-105 min-[360px]:h-16 min-[360px]:w-16 sm:h-20 sm:w-20";

/** The categories on the landing page: those on sale here first, then the others, marked "Soon", until the row is full */
export default function CategoryTiles() {
  const { products, productsLoading, catalogFailed } = useStorefront();
  const { region } = useRegion();
  const tiles = useMemo(() => {
    const open = categoryGroups(products, region);
    const missing = CATEGORY_MARTS.filter((m) => !open.some((g) => g.key === m.slug)).map((m) => ({ key: m.slug, name: m.name, img: m.img, to: `/mart/${m.slug}`, products: [] }));
    return [...open, ...missing.slice(0, Math.max(1, Math.ceil(open.length / PER_ROW)) * PER_ROW - open.length)];
  }, [products, region]);
  // Until the products are in, nothing is known to be missing
  const isKnown = tiles[0].products.length > 0 || !(productsLoading || catalogFailed);

  return (
    <section className="space-y-3" data-testid="shop-by-category">
      <SectionTitle title="Shop by category" to="/categories" />
      <div className="grid grid-cols-4 gap-1.5 min-[360px]:gap-2 sm:gap-3 lg:grid-cols-8">
        {tiles.map((t) => {
          const soon = isKnown && t.products.length === 0;
          return (
            <Link
              key={t.key}
              to={t.to}
              className="group flex min-w-0 select-none flex-col items-center rounded-2xl bg-white pb-2.5 pt-2 text-center ring-1 ring-slate-200/80 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-14px_rgba(15,23,42,0.35)] hover:ring-slate-300 active:scale-[0.97] min-[360px]:px-1 sm:px-2 sm:pb-3 sm:pt-3"
            >
              {t.img ? <img src={t.img} alt="" width="240" height="240" className={`${PICTURE} ${soon ? "opacity-60" : ""}`} /> : <ProductPhoto product={t.products[0]} widths={[160, 240]} sizes="80px" className={PICTURE} />}
              <span className={`mt-1.5 flex min-h-[30px] items-center text-[11px] font-semibold leading-tight tracking-tight min-[360px]:text-xs min-[360px]:tracking-normal sm:text-[13px] lg:min-h-[33px] ${soon ? "text-slate-500" : "text-navy-950"}`}>{t.name}</span>{" "}
              <span className="mt-0.5 min-h-[14px] text-[11px] leading-tight text-slate-500 tabular-nums">{!isKnown ? "" : soon ? "Soon" : countLabel(t.products.length, "product")}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
