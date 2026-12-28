import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import ProductCard from "../../components/ProductCard";
import MobileHeader from "../../components/ui/MobileHeader";
import EmptyState from "../../components/ui/EmptyState";
import CatalogRetry from "../../components/CatalogRetry";
import ProductGridSkeleton from "../../components/ui/ProductGridSkeleton";
import { ChevronRightIcon, StoreIcon } from "../../components/ui/Icons";
import useTmtMart from "../../components/mart/useTmtMart";
import { TMT_SHOP_PATH } from "../../config/marts";
import { useStorefront } from "../../context/AdminContext";
import { useRegion } from "../../context/RegionContext";
import { availableFirst } from "../../utils/availability";
import { chosenCategory, withChoice } from "../../utils/categoryChoice";
import { martProducts, subCategoryCounts, subCategoryOf } from "../../utils/categoryMarts";
import { brandCount } from "../../utils/martListings";
import { countLabel, rupees } from "../../utils/priceDisplay";

const GRID = "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3 lg:gap-4";

/** One category's mart: everything on sale in it in the chosen district, with its sub-categories to narrow it down. */
export default function CategoryMart({ mart }) {
  const { products, productsLoading, catalogFailed } = useStorefront();
  const { region } = useRegion();
  const [params, setParams] = useSearchParams();
  const title = `${mart.name} Mart`;
  const district = region?.name || "your district";

  const all = useMemo(() => availableFirst(martProducts(products, region, mart.slug)), [products, region, mart.slug]);
  const subs = useMemo(() => subCategoryCounts(all), [all]);
  // Kept in the address, so Back from a product returns to it
  const sub = subs.find((s) => s.name === chosenCategory(params).sub)?.name || "All";
  const shown = sub === "All" ? all : all.filter((p) => subCategoryOf(p) === sub);
  const chips = subs.length > 1 ? [{ name: "All", count: all.length }, ...subs] : [];

  return (
    <div data-storefront className="flex min-h-screen w-full max-w-full flex-col overflow-x-clip bg-[#F8FAFC] font-sans">
      <div className="hidden lg:block"><Navbar /></div>
      <MobileHeader title={title} subtitle={region?.name} fallback="/" />

      <main className={`bc-fade-in mx-auto w-full max-w-6xl flex-1 space-y-4 px-4 sm:px-6 ${Capacitor.isNativePlatform() ? "pb-24" : "pb-10"} pt-4 sm:pt-6 lg:pb-12`}>
        <div>
          <nav aria-label="Breadcrumb" className="mb-1.5 hidden text-sm text-slate-500 lg:block">
            <Link to="/" className="hover:text-navy-950">Home</Link>
            <span className="mx-1.5 text-slate-300">/</span>
            <span className="text-navy-950">{title}</span>
          </nav>
          <h1 className="hidden text-2xl font-semibold tracking-tight text-navy-950 lg:block">{title}</h1>
          {all.length > 0 && <p className="text-sm text-slate-500 tabular-nums lg:mt-0.5">{countLabel(all.length, "product")} in {district}</p>}
        </div>

        {mart.slug === "steel" && <CompareTmt />}

        {chips.length > 0 && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 no-scrollbar" role="group" aria-label="Sub-categories">
            {chips.map((c) => (
              <button
                key={c.name}
                type="button"
                aria-pressed={sub === c.name}
                onClick={() => setParams(withChoice(params, { sub: c.name }), { replace: true })}
                className={`h-9 shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold tabular-nums transition-colors ${
                  sub === c.name ? "bg-navy-950 text-white" : "bg-white text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50"
                }`}
              >
                {c.name} ({c.count})
              </button>
            ))}
          </div>
        )}

        {productsLoading && all.length === 0 ? (
          <ProductGridSkeleton className={GRID} />
        ) : catalogFailed && products.length === 0 ? (
          <CatalogRetry />
        ) : all.length === 0 ? (
          <div className="rounded-2xl bg-white ring-1 ring-slate-200/80">
            <EmptyState
              icon={StoreIcon}
              title={`${mart.name} coming soon`}
              description={`No shop in ${district} sells this on BuildCity yet.`}
              actionLabel="See what's on sale"
              actionTo="/categories"
            />
          </div>
        ) : (
          <div className={GRID}>
            {shown.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        )}
      </main>

      {!Capacitor.isNativePlatform() && <Footer />}
    </div>
  );
}

/** The way into TMT Mart, where the brands' rates stand side by side. Nothing while it is off or has nothing to sell. */
function CompareTmt() {
  const { mart, listings, isOpen } = useTmtMart();
  if (!isOpen) return null;
  const brands = brandCount(listings);
  return (
    <Link
      to={TMT_SHOP_PATH}
      data-testid="compare-tmt"
      className="group flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-200/80 transition-shadow hover:shadow-[0_10px_24px_-14px_rgba(15,23,42,0.35)] hover:ring-slate-300"
    >
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-navy-950">Compare TMT rates</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-slate-500 tabular-nums">
          {countLabel(brands, "brand")}{brands > 1 ? " side by side" : ""}, minimum order {rupees(mart.minQty)} kg
        </span>
      </span>
      <ChevronRightIcon className="h-5 w-5 shrink-0 text-brand-600 transition-transform duration-200 group-hover:translate-x-0.5" />
    </Link>
  );
}
