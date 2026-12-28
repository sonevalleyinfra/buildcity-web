import { useMemo } from "react";
import { Link } from "react-router-dom";
import SectionHeader from "./ui/SectionHeader";
import { useStorefront } from "../context/AdminContext";
import { useRegion } from "../context/RegionContext";
import { CATEGORY_MARTS, martProducts } from "../utils/categoryMarts";
import { countLabel } from "../utils/priceDisplay";

const listOf = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]);

/** The categories on the home page. Each one on sale here opens its mart; the rest are named in one line. */
export default function ShopByCategory() {
  const { products, productsLoading } = useStorefront();
  const { region } = useRegion();
  const marts = useMemo(() => CATEGORY_MARTS.map((m) => ({ ...m, count: martProducts(products, region, m.slug).length })), [products, region]);
  const open = marts.filter((m) => m.count > 0);
  const soon = marts.filter((m) => m.count === 0);
  // Until the products are in, nothing is known to be missing
  const loading = productsLoading && open.length === 0;
  if (!loading && open.length === 0) return null;

  return (
    <section className="space-y-3.5" data-testid="shop-by-category">
      <SectionHeader title="Shop by category" linkTo="/categories" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:gap-4">
        {loading
          ? [1, 2, 3, 4].map((n) => <div key={n} className="bc-skeleton h-[108px] rounded-2xl lg:h-32" />)
          : open.map((m) => (
              <Link
                key={m.slug}
                to={`/mart/${m.slug}`}
                className="group relative flex h-[108px] min-w-0 select-none flex-col overflow-hidden rounded-2xl bg-cement-100 px-3.5 py-3 transition-colors hover:bg-cement-200 active:scale-[0.99] lg:h-32 lg:px-4 lg:py-3.5"
              >
                <span className="display max-w-[8.5rem] text-[19px] text-navy-950 lg:text-[21px]">{m.name}</span>{" "}
                <span className="mt-1 text-xs text-slate-600 tabular-nums lg:text-[13px]">{countLabel(m.count, "product")}</span>
                <img
                  src={m.img}
                  alt=""
                  width="240"
                  height="240"
                  loading="lazy"
                  className="absolute -bottom-2 -right-2 h-[84px] w-[84px] object-contain mix-blend-multiply transition-transform duration-300 ease-out group-hover:scale-105 lg:h-28 lg:w-28"
                />
              </Link>
            ))}
      </div>
      {!loading && soon.length > 0 && (
        <p className="text-[13px] leading-snug text-slate-600">
          Coming soon: {listOf(soon.map((m) => m.name.toLowerCase().replace("tmt", "TMT")))}.
        </p>
      )}
    </section>
  );
}
