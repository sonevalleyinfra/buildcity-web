import { useMemo } from "react";
import { useSearchParams, Link } from "react-router-dom";
import Navbar from "../../components/Navbar";
import ProductCard from "../../components/ProductCard";
import MobileHeader from "../../components/ui/MobileHeader";
import { realMrp } from "../../utils/priceDisplay";
import SearchField from "../../components/ui/SearchField";
import useSearchText from "../../components/ui/useSearchText";
import EmptyState from "../../components/ui/EmptyState";
import CatalogRetry from "../../components/CatalogRetry";
import ProductGridSkeleton from "../../components/ui/ProductGridSkeleton";
import { SearchIcon } from "../../components/ui/Icons";
import MartCard from "../../components/mart/MartCard";
import { useRegion } from "../../context/RegionContext";
import { useStorefront } from "../../context/AdminContext";
import { cleanProductImage } from "../../utils/productImage";
import { availableFirst, isAvailable } from "../../utils/availability";
import { searchProducts, searchSuggestions } from "../../utils/productSearch";
import { isLoose } from "../../utils/steelPricing";

// Things on sale here that a customer can tap instead of typing
function Suggestions({ names }) {
  if (names.length === 0) return null;
  return (
    <ul className="mt-4 flex max-w-sm flex-wrap justify-center gap-2" aria-label="Suggested searches">
      {names.map((name) => (
        <li key={name}>
          <Link
            to={`/search?q=${encodeURIComponent(name)}`}
            className="inline-flex h-10 items-center rounded-full bg-white px-4 text-sm font-semibold text-navy-950 ring-1 ring-slate-200 transition-colors hover:bg-slate-50 active:scale-[0.97]"
          >
            {name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function SearchResults() {
  const [searchParams] = useSearchParams();
  const { region } = useRegion();
  const { products = [], productsLoading, catalogFailed } = useStorefront();
  const [query, setQuery, searchNow] = useSearchText();
  const shownQuery = (searchParams.get("q") || "").trim();

  // Every approved listing in the chosen district
  const inDistrict = useMemo(() => {
    const activeRegName = (region?.name || "Varanasi").toLowerCase().trim();
    return products.filter((p) => {
      if (p.approvalStatus !== "APPROVED" || p.isActive === false || p.isVendorSuspended) return false;
      const pRegName = (p.regionName || p.districtName || p.vendor?.region?.name || "").toLowerCase().trim();
      if (!pRegName || !activeRegName) return true;
      return pRegName === activeRegName || pRegName.includes(activeRegName) || activeRegName.includes(pRegName);
    });
  }, [products, region]);

  const { results, corrected } = useMemo(() => {
    const found = searchProducts(inDistrict, shownQuery);
    // Each listing with its shop name and the price a card shows
    const cards = availableFirst(found.results).map((p) => {
      const itemPrice = Math.round(Number(p.price) || 100);
      return {
        ...p,
        brand: p.brand || "BuildCity Certified",
        vendorName: p.vendorName || p.vendor?.shopName || "District Vendor",
        img: cleanProductImage(p, p.categoryName || p.category, p.name),
        mrp: realMrp(itemPrice, p.mrp),
        price: itemPrice,
      };
    });
    return { results: cards, corrected: found.corrected };
  }, [inDistrict, shownQuery]);

  const suggestions = useMemo(() => searchSuggestions(inDistrict.filter(isAvailable)), [inDistrict]);

  // Enter searches at once and closes the phone keyboard, so the results are not hidden behind it
  const handleSubmit = (e) => {
    e.preventDefault();
    searchNow(query);
    document.activeElement?.blur?.();
  };

  return (
    <div data-storefront className="min-h-screen bg-surface pb-24 lg:pb-12">
      <div className="hidden lg:block">
        <Navbar />
      </div>
      <MobileHeader title="Search">
        <SearchField value={query} onChange={setQuery} onSubmit={handleSubmit} autoFocus={!shownQuery} />
      </MobileHeader>

      <main className="bc-fade-in max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
        <div className="mb-5">
          <nav aria-label="Breadcrumb" className="hidden lg:block text-sm text-slate-500 mb-1.5">
            <Link to="/" className="hover:text-navy-950">Home</Link>
            <span className="mx-1.5 text-slate-300">/</span>
            <span className="text-navy-950">Search</span>
          </nav>
          <h1 className="text-lg sm:text-2xl font-semibold tracking-tight text-navy-950 break-words">
            {shownQuery ? <>Results for “{corrected || shownQuery}”</> : "Search products"}
          </h1>
          {shownQuery && !productsLoading && results.length > 0 && (
            <p className="mt-0.5 text-sm text-slate-500 tabular-nums" role="status">
              {corrected && <>Nothing matched “{shownQuery}”. </>}
              {results.length} {results.length === 1 ? "product" : "products"} in {region.name}
            </p>
          )}
        </div>

        {productsLoading && shownQuery ? (
          <ProductGridSkeleton className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4" />
        ) : catalogFailed && products.length === 0 ? (
          <CatalogRetry />
        ) : results.length === 0 ? (
          <div className="rounded-2xl bg-white ring-1 ring-slate-200/80">
            <EmptyState
              icon={SearchIcon}
              title={shownQuery ? `No results for “${shownQuery}”` : "What are you looking for?"}
              description={
                shownQuery
                  ? `Nothing on sale in ${region.name} matches. ${suggestions.length > 0 ? "Check the spelling, or try one of these." : "Check the spelling."}`
                  : `Search by product, brand, thickness or shop.${suggestions.length > 0 ? ` On sale in ${region.name}:` : ""}`
              }
              actionLabel={shownQuery ? "Browse categories" : undefined}
              actionTo={shownQuery ? "/categories" : undefined}
            >
              {!productsLoading && <Suggestions names={suggestions} />}
            </EmptyState>
          </div>
        ) : (
          <div className="space-y-4">
            {/* A search that found TMT: offer the mart, where every brand's rates are side by side */}
            {results.some((p) => p.tmt && !isLoose(p.tmt)) && <MartCard />}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
              {results.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
