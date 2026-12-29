import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import CatalogRetry from "../../components/CatalogRetry";
import Footer from "../../components/Footer";
import Navbar from "../../components/Navbar";
import ShopByCategory from "../../components/ShopByCategory";
import BannerSlider from "../../components/home/BannerSlider";
import HelpButton from "../../components/home/HelpButton";
import HomeHeader from "../../components/home/HomeHeader";
import HomeTools from "../../components/home/HomeTools";
import OfferCard, { OFFER_GRID, OfferSkeleton } from "../../components/home/OfferCard";
import SectionTitle from "../../components/home/SectionTitle";
import Services from "../../components/home/Services";
import TopBrands from "../../components/home/TopBrands";
import EmptyState from "../../components/ui/EmptyState";
import { ArrowRightIcon, StoreIcon } from "../../components/ui/Icons";
import { useStorefront } from "../../context/AdminContext";
import { useRegion } from "../../context/RegionContext";
import { isAvailable } from "../../utils/availability";
import { bestOffers } from "../../utils/bestOffers";
import { cardFacts } from "../../utils/cardFacts";
import { districtProducts } from "../../utils/categoryMarts";

// Fills whole rows at every width: 2, 3, 4 and 6 columns
const OFFERS_SHOWN = 12;

/**
 * The landing page. It has a look of its own (docs/design.md): white cards on a pale ground, and Inter for headings too,
 * also in the parts it shares with the other pages.
 */
export default function Home() {
  const { region } = useRegion();
  const { products, productsLoading, catalogFailed } = useStorefront();
  const district = region?.name || "Varanasi";
  const listings = useMemo(() => districtProducts(products, region), [products, region]);
  const onSale = useMemo(() => listings.filter(isAvailable), [listings]);
  const offers = useMemo(() => bestOffers(onSale, OFFERS_SHOWN), [onSale]);
  const bestDiscount = useMemo(() => Math.max(0, ...onSale.map((p) => cardFacts(p).off)), [onSale]);

  return (
    <div data-storefront className="min-h-screen w-full max-w-full overflow-x-clip bg-surface [--font-display:var(--font-sans)]">
      <div className="hidden lg:block"><Navbar /></div>
      <HomeHeader />

      <main className={`bc-fade-in mx-auto max-w-6xl space-y-8 px-4 pt-4 sm:space-y-10 sm:px-6 sm:pt-6 ${Capacitor.isNativePlatform() ? "pb-24" : "pb-10"}`}>
        <h1 className="sr-only">Building material, delivered to your site in {district}</h1>
        <div className="space-y-3 sm:space-y-4">
          <BannerSlider />
          <HomeTools />
        </div>
        <ShopByCategory heading={<SectionTitle title="Shop by category" to="/categories" />} />
        <TopBrands products={listings} />
        <Services />

        <section className="space-y-3">
          <SectionTitle
            title={`Best offers in ${district}`} to="/categories"
            badge={onSale.length > 0 && <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/15 tabular-nums">{onSale.length} live</span>}
          />
          {offers.length > 0 ? (
            <div className={OFFER_GRID}>{offers.map((p) => <OfferCard key={p.id} product={p} />)}</div>
          ) : productsLoading ? (
            <div className={OFFER_GRID} aria-busy="true" aria-label="Loading products">{Array.from({ length: OFFERS_SHOWN }, (_, n) => <OfferSkeleton key={n} />)}</div>
          ) : catalogFailed ? (
            <CatalogRetry />
          ) : (
            <div className="rounded-2xl bg-white ring-1 ring-slate-200/80">
              <EmptyState icon={StoreIcon} title={`No products in ${district} yet`} description="Local shops are being added. Please check back soon." />
            </div>
          )}
        </section>

        {bestDiscount > 0 && (
          <section className="flex items-center justify-between gap-4 rounded-2xl bg-navy-950 p-4 text-white sm:p-6">
            <div className="min-w-0">
              <h2 className="text-base font-semibold leading-tight sm:text-lg">Offers on material</h2>
              <p className="mb-3.5 mt-1 text-sm text-slate-300">Up to {bestDiscount}% off MRP on selected products</p>
              <Link to="/categories" className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-navy-950 transition-colors hover:bg-slate-100 active:scale-[0.98]">
                See offers <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </div>
            <img src="/categories/cement.webp" alt="" loading="lazy" className="h-20 w-20 shrink-0 rounded-xl object-cover sm:h-24 sm:w-24" />
          </section>
        )}
      </main>

      {/* The phone apps have no footer: Profile leads to the same pages */}
      {!Capacitor.isNativePlatform() && <Footer />}
      <HelpButton />
    </div>
  );
}
