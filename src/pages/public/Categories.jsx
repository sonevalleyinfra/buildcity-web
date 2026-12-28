import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import AskForIt from "../../components/AskForIt";
import CatalogRetry from "../../components/CatalogRetry";
import CategoryTabs from "../../components/CategoryTabs";
import Footer from "../../components/Footer";
import Navbar from "../../components/Navbar";
import ProductBrowser from "../../components/ProductBrowser";
import { ComingSoon } from "../../components/ShopByCategory";
import CategoryRow from "../../components/mart/CategoryRow";
import EmptyState from "../../components/ui/EmptyState";
import { StoreIcon } from "../../components/ui/Icons";
import MobileHeader from "../../components/ui/MobileHeader";
import ProductGridSkeleton from "../../components/ui/ProductGridSkeleton";
import ProductShelf from "../../components/ui/ProductShelf";
import SearchField from "../../components/ui/SearchField";
import { useStorefront } from "../../context/AdminContext";
import { useRegion } from "../../context/RegionContext";
import { categoryGroups, chosenGroup } from "../../utils/browse";
import { chosenCategory, withChoice } from "../../utils/categoryChoice";
import { countLabel } from "../../utils/priceDisplay";
import usePageTitle from "../../utils/usePageTitle";

// One row on a computer; phones scroll sideways
const ON_A_SHELF = 5;

/** Everything on sale in the district: a shelf per material, or one material's products. The choice lives in the address. */
export default function Categories() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { products, productsLoading, catalogFailed } = useStorefront();
  const { region } = useRegion();
  const [query, setQuery] = useState("");
  const groups = useMemo(() => categoryGroups(products, region), [products, region]);
  const group = chosenGroup(chosenCategory(params).cat, groups);
  const district = region?.name || "your district";
  const count = groups.reduce((sum, g) => sum + g.products.length, 0);
  const choose = (name) => setParams(withChoice(params, { cat: name }), { replace: true });
  usePageTitle(group ? group.name : "All materials");

  const search = (e) => {
    e.preventDefault();
    navigate(query.trim() ? `/search?q=${encodeURIComponent(query.trim())}` : "/search");
  };

  let content;
  if (productsLoading && count === 0) content = <ProductGridSkeleton />;
  else if (catalogFailed && products.length === 0) content = <CatalogRetry />;
  else if (group && group.products.length === 0) {
    content = (
      <EmptyState
        icon={StoreIcon} title={`${group.name} coming soon`} description={`No shop in ${district} sells this on BuildCity yet.`}
        actionLabel="See what's on sale" onAction={() => choose("All")}
      >
        <AskForIt what={group.name} className="mt-5" />
      </EmptyState>
    );
  } else if (group) {
    content = (
      <div className="space-y-4 lg:space-y-6">
        <CategoryRow slug={group.key} className="lg:max-w-md" />
        <ProductBrowser key={group.key} products={group.products} />
      </div>
    );
  } else if (count === 0) {
    content = (
      <EmptyState icon={StoreIcon} title={`No products in ${district} yet`} description="Local shops are being added. Please check back soon.">
        <AskForIt className="mt-5" />
      </EmptyState>
    );
  } else {
    content = (
      <div className="space-y-10 lg:space-y-16">
        {groups.map((g) => (
          <ProductShelf key={g.key} title={g.name} products={g.products.slice(0, ON_A_SHELF)} linkTo={g.to} linkLabel={`See all ${g.products.length}`} />
        ))}
        <div className="flex flex-col items-start gap-4 border-t border-cement-200 pt-6 lg:flex-row lg:items-center lg:justify-between">
          <ComingSoon />
          <AskForIt />
        </div>
      </div>
    );
  }

  return (
    <div data-storefront className="flex min-h-screen w-full max-w-full flex-col overflow-x-clip bg-white">
      <div className="hidden lg:block"><Navbar /></div>
      <MobileHeader title="Categories" titleAs="p">
        <SearchField value={query} onChange={setQuery} onSubmit={search} />
      </MobileHeader>

      <main className={`bc-fade-in mx-auto w-full max-w-6xl flex-1 px-4 pt-4 sm:px-6 lg:pb-20 lg:pt-10 ${Capacitor.isNativePlatform() ? "pb-24" : "pb-12"}`}>
        {(count > 0 || group) && <CategoryTabs groups={groups} chosen={group ? group.key : null} onChoose={choose} />}
        <h1 className={`display mt-6 text-[28px] text-navy-950 lg:mt-10 lg:text-[42px] ${group ? "mb-3.5 lg:mb-5" : "mb-1 lg:mb-2"}`}>{group ? group.name : "All products"}</h1>
        {!group && count > 0 && <p className="mb-6 text-sm text-slate-600 tabular-nums lg:mb-10 lg:text-[15px]">{countLabel(count, "product")} in {district}</p>}
        {content}
      </main>
      {!Capacitor.isNativePlatform() && <Footer />}
    </div>
  );
}
