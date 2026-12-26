import { useMemo } from "react";
import { Link } from "react-router-dom";
import SectionHeader from "./ui/SectionHeader";
import { useStorefront } from "../context/AdminContext";
import { useRegion } from "../context/RegionContext";
import { availableFirst } from "../utils/availability";
import { CATEGORY_MARTS, martProducts } from "../utils/categoryMarts";
import { countLabel } from "../utils/priceDisplay";

/** The categories on the home page. Each opens its mart; those with nothing on sale here yet come last, marked "Soon". */
export default function ShopByCategory() {
  const { products, productsLoading } = useStorefront();
  const { region } = useRegion();
  const marts = useMemo(() => {
    const counted = CATEGORY_MARTS.map((m) => ({ ...m, count: martProducts(products, region, m.slug).length }));
    return availableFirst(counted, (m) => m.count > 0);
  }, [products, region]);
  // Until the products are in, nothing is known to be missing
  const loading = productsLoading && marts.every((m) => m.count === 0);

  return (
    <section className="space-y-3" data-testid="shop-by-category">
      <SectionHeader title="Shop by category" linkTo="/categories" />
      <div className="grid grid-cols-4 gap-1.5 min-[360px]:gap-2 sm:gap-3 lg:grid-cols-8">
        {marts.map((m) => {
          const soon = !loading && m.count === 0;
          return (
            <Link
              key={m.slug}
              to={`/mart/${m.slug}`}
              className="group flex min-w-0 select-none flex-col items-center rounded-2xl bg-white pb-2.5 min-[360px]:px-1 pt-2 text-center ring-1 ring-slate-200/80 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-14px_rgba(15,23,42,0.35)] hover:ring-slate-300 active:scale-[0.97] sm:px-2 sm:pb-3 sm:pt-3"
            >
              <img
                src={m.img}
                alt=""
                width="240"
                height="240"
                className={`h-14 w-14 object-contain transition-transform duration-200 group-hover:scale-105 min-[360px]:h-16 min-[360px]:w-16 sm:h-20 sm:w-20 ${soon ? "opacity-60" : ""}`}
              />
              <span className={`mt-1.5 flex min-h-[30px] items-center text-[11px] font-semibold leading-tight min-[360px]:text-xs sm:text-[13px] lg:min-h-[33px] ${soon ? "text-slate-500" : "text-navy-950"}`}>{m.name}</span>
              <span className={`mt-0.5 min-h-[14px] text-[11px] leading-tight tabular-nums ${soon ? "text-slate-400" : "text-slate-500"}`}>
                {loading ? "" : soon ? "Soon" : countLabel(m.count, "product")}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
