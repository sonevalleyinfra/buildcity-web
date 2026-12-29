import { useMemo } from "react";
import { Link } from "react-router-dom";
import SectionTitle from "./SectionTitle";
import { BRANDS } from "../../data/brands";
import { brandsToShow } from "../../utils/availability";
import { isLoose } from "../../utils/steelPricing";

/** The brands in one line, always: those on sale here first, the rest marked "Soon". `products` are the district's listings. */
export default function TopBrands({ products }) {
  // What sand and gitti carry as a brand is the river or quarry they come from
  const brands = useMemo(() => brandsToShow(BRANDS, products.filter((p) => !isLoose(p.tmt))), [products]);
  // Until the products are in, nothing is known to be missing
  const isKnown = products.length > 0;
  return (
    <section className="space-y-3" data-testid="top-brands">
      <SectionTitle title="Top brands" to="/categories" />
      <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pt-1 no-scrollbar sm:-mx-6 sm:gap-4 sm:px-6 lg:mx-0 lg:gap-2 lg:px-px">
        {brands.map((b) => {
          const soon = isKnown && !b.available;
          return (
            <Link
              key={b.name}
              to={b.available ? `/search?q=${encodeURIComponent(b.search)}` : `/categories?cat=${encodeURIComponent(b.category)}`}
              className="group flex w-[74px] shrink-0 flex-col items-center text-center transition-transform active:scale-[0.97] sm:w-[84px] lg:w-[72px]"
            >
              <span className={`flex h-16 w-16 select-none items-center justify-center overflow-hidden rounded-full bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-slate-200 transition-[transform,box-shadow] duration-200 group-hover:-translate-y-0.5 group-hover:shadow-[0_8px_18px_-8px_rgba(15,23,42,0.25)] group-hover:ring-slate-300 sm:h-18 sm:w-18 lg:h-16 lg:w-16 ${soon ? "opacity-60 grayscale" : ""}`}>
                {b.logo ? <img src={b.logo} alt="" width="72" height="72" loading="lazy" className="h-full w-full object-cover" /> : <span aria-hidden="true" className="text-lg font-semibold text-navy-950">{b.name.slice(0, 2).toUpperCase()}</span>}
              </span>
              <span className={`mt-2 line-clamp-2 text-xs font-medium leading-tight ${soon ? "text-slate-500" : "text-slate-700 group-hover:text-navy-950"}`}>{b.name}</span>
              {soon && <span className="mt-0.5 text-[11px] leading-tight text-slate-500">Soon</span>}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
