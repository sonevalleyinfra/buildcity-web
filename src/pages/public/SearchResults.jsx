import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AskForIt from "../../components/AskForIt";
import CatalogRetry from "../../components/CatalogRetry";
import Navbar from "../../components/Navbar";
import ShopByCategory from "../../components/ShopByCategory";
import BrandChips from "../../components/home/BrandChips";
import CategoryRow from "../../components/mart/CategoryRow";
import { ChatIcon } from "../../components/ui/Icons";
import MobileHeader from "../../components/ui/MobileHeader";
import ProductGrid from "../../components/ui/ProductGrid";
import ProductGridSkeleton from "../../components/ui/ProductGridSkeleton";
import SearchField from "../../components/ui/SearchField";
import useSearchText from "../../components/ui/useSearchText";
import { useStorefront } from "../../context/AdminContext";
import { useRegion } from "../../context/RegionContext";
import { availableFirst, isAvailable } from "../../utils/availability";
import { districtProducts } from "../../utils/categoryMarts";
import { countLabel } from "../../utils/priceDisplay";
import { searchProducts, searchSuggestions } from "../../utils/productSearch";
import { isLoose } from "../../utils/steelPricing";
import usePageTitle from "../../utils/usePageTitle";

// Things on sale here that a customer can tap instead of typing
function Suggestions({ names }) {
  if (names.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Suggested searches">
      {names.map((name) => (
        <li key={name}>
          <Link
            to={`/search?q=${encodeURIComponent(name)}`}
            className="inline-flex h-11 items-center rounded-full bg-cement-100 px-4 text-sm font-semibold text-navy-950 transition-colors hover:bg-cement-200 active:scale-[0.98]"
          >
            {name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function SearchResults() {
  const [params] = useSearchParams();
  const { region } = useRegion();
  const { products, productsLoading, catalogFailed, assistantOpen } = useStorefront();
  const [query, setQuery, searchNow] = useSearchText();
  const asked = (params.get("q") || "").trim();
  const district = region?.name || "your district";
  const listings = useMemo(() => districtProducts(products, region), [products, region]);
  const { results, corrected } = useMemo(() => {
    const found = searchProducts(listings, asked);
    return { ...found, results: availableFirst(found.results) };
  }, [listings, asked]);
  const suggestions = useMemo(() => searchSuggestions(listings.filter(isAvailable), 10), [listings]);
  usePageTitle(asked ? `${asked} in ${district}` : "Search");

  // Enter searches at once and closes the phone keyboard, so the results are not hidden behind it
  const submit = (e) => {
    e.preventDefault();
    searchNow(query);
    document.activeElement?.blur?.();
  };

  const title = "display break-words text-[28px] text-navy-950 lg:text-[42px]";
  let content;
  if (productsLoading && listings.length === 0) content = <ProductGridSkeleton />;
  else if (catalogFailed && products.length === 0) content = <CatalogRetry />;
  else if (!asked) {
    content = (
      <div className="space-y-10">
        <div>
          <h1 className={title}>What are you looking for?</h1>
          <p className="mt-2 text-sm text-slate-600 lg:text-[15px]">Type a product, brand, thickness or shop, in English or Hindi.</p>
        </div>
        <ShopByCategory />
        <BrandChips products={listings} />
      </div>
    );
  } else if (results.length === 0) {
    content = (
      <>
        <h1 className={title}>No results for “{asked}”</h1>
        <p className="mb-5 mt-2 text-sm text-slate-600 lg:text-[15px]">
          Nothing on sale in {district} matches. {suggestions.length > 0 ? "Check the spelling, or try one of these." : "Check the spelling."}
        </p>
        <Suggestions names={suggestions} />
        <div className="mt-6 flex flex-wrap gap-2.5">
          {assistantOpen && (
            <Link to={`/ask?q=${encodeURIComponent(asked)}`} className="inline-flex min-h-12 items-center justify-center gap-2.5 rounded-xl bg-navy-950 px-5 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-navy-900 active:scale-[0.98]">
              <ChatIcon className="h-5 w-5" /> Ask BuildCity
            </Link>
          )}
          <AskForIt what={`“${asked}”`} />
        </div>
      </>
    );
  } else {
    content = (
      <>
        <h1 className={title}>Results for “{corrected || asked}”</h1>
        <p role="status" className="mb-5 mt-2 text-sm text-slate-600 tabular-nums lg:mb-8 lg:text-[15px]">
          {corrected && <>Nothing matched “{asked}”. </>}
          {countLabel(results.length, "product")} in {district}
        </p>
        {/* A search that found TMT: every brand's rates are side by side in the mart */}
        {results.some((p) => p.tmt && !isLoose(p.tmt)) && <CategoryRow slug="steel" className="mb-6 lg:max-w-md" />}
        <ProductGrid products={results} />
      </>
    );
  }

  return (
    <div data-storefront className="min-h-screen bg-white pb-24 lg:pb-16">
      <div className="hidden lg:block"><Navbar /></div>
      <MobileHeader title="Search" titleAs="p">
        <SearchField value={query} onChange={setQuery} onSubmit={submit} autoFocus={!asked} />
      </MobileHeader>
      <main className="bc-fade-in mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:pt-10">{content}</main>
    </div>
  );
}
