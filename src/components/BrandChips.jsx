import { useMemo } from "react";
import { Link } from "react-router-dom";
import SectionHeader from "./ui/SectionHeader";
import { BRANDS } from "../data/brands";
import { brandsToShow } from "../utils/availability";
import { isLoose } from "../utils/steelPricing";

/** The brands on sale here today, on the Search page; a tap searches for one. `products` are the district's listings. */
export default function BrandChips({ products }) {
  // What sand and gitti carry as a brand is the river or quarry they come from
  const brands = useMemo(() => brandsToShow(BRANDS, products.filter((p) => !isLoose(p.tmt))).filter((b) => b.available), [products]);
  if (brands.length < 2) return null;
  return (
    <section className="space-y-3.5" data-testid="top-brands">
      <SectionHeader title="Brands on sale here" />
      <ul className="-mx-4 grid auto-cols-max grid-flow-col grid-rows-2 gap-2 overflow-x-auto px-4 py-px no-scrollbar sm:-mx-6 sm:px-6 lg:mx-0 lg:flex lg:flex-wrap lg:gap-2.5 lg:px-0">
        {brands.map((b) => (
          <li key={b.name}>
            <Link
              to={`/search?q=${encodeURIComponent(b.search)}`}
              className={`flex h-12 items-center gap-2.5 rounded-full bg-white pr-4 text-navy-950 ring-1 ring-inset ring-cement-200 transition-colors hover:bg-cement-50 active:scale-[0.98] ${b.logo ? "pl-1.5" : "pl-4"}`}
            >
              {b.logo && <img src={b.logo} alt="" width="36" height="36" loading="lazy" className="h-9 w-9 rounded-full object-cover ring-1 ring-cement-200" />}
              <span className="display whitespace-nowrap text-[17px]">{b.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
