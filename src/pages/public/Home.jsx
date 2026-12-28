import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import CatalogRetry from "../../components/CatalogRetry";
import Footer from "../../components/Footer";
import Navbar from "../../components/Navbar";
import ShopByCategory from "../../components/ShopByCategory";
import BannerStrip from "../../components/home/BannerStrip";
import BrandChips from "../../components/home/BrandChips";
import HomeHeader from "../../components/home/HomeHeader";
import HowMuch from "../../components/home/HowMuch";
import SendList from "../../components/home/SendList";
import Services from "../../components/home/Services";
import TodaysRates from "../../components/home/TodaysRates";
import EmptyState from "../../components/ui/EmptyState";
import { StoreIcon } from "../../components/ui/Icons";
import ProductGrid from "../../components/ui/ProductGrid";
import ProductGridSkeleton from "../../components/ui/ProductGridSkeleton";
import SectionHeader from "../../components/ui/SectionHeader";
import { useStorefront } from "../../context/AdminContext";
import { useRegion } from "../../context/RegionContext";
import { bestOffers } from "../../utils/bestOffers";
import { districtProducts } from "../../utils/categoryMarts";

// Fills whole rows at every width: 2, 3, 4 and 5 columns
const OFFERS_SHOWN = 10;

export default function Home() {
  const { region } = useRegion();
  const { products, productsLoading, catalogFailed } = useStorefront();
  const district = region?.name || "Varanasi";
  const listings = useMemo(() => districtProducts(products, region), [products, region]);
  const offers = useMemo(() => bestOffers(listings, OFFERS_SHOWN), [listings]);
  const loading = productsLoading && listings.length === 0;

  return (
    <div data-storefront className="min-h-screen w-full max-w-full overflow-x-clip bg-white">
      <div className="hidden lg:block"><Navbar /></div>
      <HomeHeader />

      <main className={`bc-fade-in mx-auto max-w-6xl space-y-9 px-4 sm:px-6 sm:pt-5 lg:space-y-14 lg:pt-6 ${Capacitor.isNativePlatform() ? "pb-24" : "pb-12 lg:pb-16"}`}>
        {/* On phones the board runs from edge to edge, right under the header */}
        <div className="-mx-4 sm:mx-0"><TodaysRates /></div>

        <SendList />
        <HowMuch />
        <ShopByCategory />

        <section className="space-y-3.5">
          <SectionHeader title={`Best offers in ${district}`} linkTo="/categories" />
          {loading ? (
            <ProductGridSkeleton count={OFFERS_SHOWN} />
          ) : catalogFailed && listings.length === 0 ? (
            <CatalogRetry />
          ) : offers.length === 0 ? (
            <div className="rounded-2xl bg-cement-50">
              <EmptyState icon={StoreIcon} title={`No products in ${district} yet`} description="Local shops are being added. Please check back soon." />
            </div>
          ) : (
            <>
              <ProductGrid products={offers} />
              {listings.length > offers.length && (
                <div className="flex justify-center pt-4">
                  <Link to="/categories" className="inline-flex h-12 items-center rounded-xl bg-cement-100 px-6 text-[15px] font-semibold text-navy-950 transition-colors hover:bg-cement-200 active:scale-[0.98] tabular-nums">
                    See all {listings.length} products
                  </Link>
                </div>
              )}
            </>
          )}
        </section>

        <BrandChips products={listings} />
        <BannerStrip />
        <Services />
      </main>

      {/* The phone apps have no footer: Profile leads to the same pages */}
      {!Capacitor.isNativePlatform() && <Footer />}
    </div>
  );
}
