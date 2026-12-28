import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import AskForIt from "../../components/AskForIt";
import CatalogRetry from "../../components/CatalogRetry";
import Footer from "../../components/Footer";
import Navbar from "../../components/Navbar";
import ProductBrowser from "../../components/ProductBrowser";
import CategoryRow from "../../components/mart/CategoryRow";
import EmptyState from "../../components/ui/EmptyState";
import { ChevronRightIcon, SearchIcon, StoreIcon } from "../../components/ui/Icons";
import MobileHeader from "../../components/ui/MobileHeader";
import ProductGridSkeleton from "../../components/ui/ProductGridSkeleton";
import { useStorefront } from "../../context/AdminContext";
import { useRegion } from "../../context/RegionContext";
import { HINDI } from "../../data/hindiWords";
import { availableFirst } from "../../utils/availability";
import { martProducts } from "../../utils/categoryMarts";
import usePageTitle from "../../utils/usePageTitle";

const HINDI_NAMES = { cement: HINDI.cement, steel: HINDI.tmt, sand: `${HINDI.sand} ${HINDI.gitti}`, paints: HINDI.paint };

/** One category's mart: everything on sale in it in the chosen district */
export default function CategoryMart({ mart }) {
  const { products, productsLoading, catalogFailed } = useStorefront();
  const { region } = useRegion();
  const title = `${mart.name} Mart`;
  const hindi = HINDI_NAMES[mart.slug];
  const listings = useMemo(() => availableFirst(martProducts(products, region, mart.slug)), [products, region, mart.slug]);
  usePageTitle(title);

  return (
    <div data-storefront className="flex min-h-screen w-full max-w-full flex-col overflow-x-clip bg-white">
      <div className="hidden lg:block"><Navbar /></div>
      <MobileHeader
        title={title} fallback="/" showBell={false}
        subtitle={hindi && <span lang="hi" className="hindi text-[14px]">{hindi}</span>}
        actions={
          <Link to="/search" aria-label="Search materials" className="flex h-10 w-10 items-center justify-center rounded-xl text-navy-900 transition-colors hover:bg-cement-100">
            <SearchIcon className="h-[21px] w-[21px]" />
          </Link>
        }
      />

      <main className={`bc-fade-in mx-auto w-full max-w-6xl flex-1 space-y-4 px-4 pt-4 sm:px-6 lg:space-y-6 lg:pb-20 lg:pt-6 ${Capacitor.isNativePlatform() ? "pb-24" : "pb-12"}`}>
        <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-sm text-slate-600 lg:flex">
          <Link to="/" className="hover:text-navy-950">Home</Link>
          <ChevronRightIcon className="h-3.5 w-3.5 text-slate-400" />
          <span className="text-navy-950">{title}</span>
        </nav>
        <div className="lg:flex lg:items-center lg:justify-between lg:gap-10">
          <div className="hidden items-baseline gap-4 lg:flex">
            <h1 className="display text-[52px] text-navy-950">{title}</h1>
            {hindi && <span lang="hi" className="hindi text-[34px] leading-none text-brand-600">{hindi}</span>}
          </div>
          <CategoryRow slug={mart.slug} className="lg:w-[25rem]" />
        </div>

        {productsLoading && listings.length === 0 ? (
          <ProductGridSkeleton />
        ) : catalogFailed && products.length === 0 ? (
          <CatalogRetry />
        ) : listings.length === 0 ? (
          <EmptyState
            icon={StoreIcon} title={`${mart.name} coming soon`} description={`No shop in ${region?.name || "your district"} sells this on BuildCity yet.`}
            actionLabel="See what's on sale" actionTo="/categories"
          >
            <AskForIt what={mart.name} className="mt-5" />
          </EmptyState>
        ) : (
          <ProductBrowser products={listings} />
        )}
      </main>
      {!Capacitor.isNativePlatform() && <Footer />}
    </div>
  );
}
