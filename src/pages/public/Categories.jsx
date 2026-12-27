import { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate, useSearchParams, useNavigationType } from "react-router-dom";
import { useStorefront } from "../../context/AdminContext";
import { useRegion } from "../../context/RegionContext";
import Navbar from "../../components/Navbar";
import ProductCard from "../../components/ProductCard";
import MobileHeader from "../../components/ui/MobileHeader";
import { countLabel } from "../../utils/priceDisplay";
import SearchField from "../../components/ui/SearchField";
import SectionHeader from "../../components/ui/SectionHeader";
import EmptyState from "../../components/ui/EmptyState";
import CatalogRetry from "../../components/CatalogRetry";
import ProductGridSkeleton from "../../components/ui/ProductGridSkeleton";
import { CloseIcon, GridIcon, PackageIcon } from "../../components/ui/Icons";
import Footer from "../../components/Footer";
import MartCard from "../../components/mart/MartCard";
import { Capacitor } from "@capacitor/core";
import { resolveCategoryBubbleImage } from "../vendor/utils/productImage";
import { availableFirst } from "../../utils/availability";
import { chosenCategory, withChoice } from "../../utils/categoryChoice";
import { getSubCategoriesForCategory, inferSubCategoryName } from "../../data/subcategoriesData";

const category8Grid = [
  { name: "Cement", countTag: "Cement", img: "/categories/cement.png" },
  { name: "Paints", countTag: "Paints", img: "/categories/paints.png" },
  { name: "Steel", countTag: "Steel", img: "/categories/steel.png" },
  { name: "Sand & Gitti", countTag: "Sand & Gitti", img: "/categories/crushed_stone.png" },
  { name: "Plumbing", countTag: "Plumbing", img: "/categories/plumbing.png" },
  { name: "Electrical", countTag: "Electrical", img: "/categories/electrical.webp" },
  { name: "Sanitary", countTag: "Sanitary", img: "/categories/sanitary.webp" },
  { name: "Hardware", countTag: "Hardware", img: "/categories/hardware.webp" },
  { name: "Tiles", countTag: "Tiles", img: "/categories/tiles.png" },
];

// The admin may name the category "Sand & Gitti", "Crushed Stone" or "Aggregates": all fill the same tile
const isSandGitti = (cat) => ["sand", "gitti", "stone", "aggregate"].some((word) => cat.includes(word));

export default function Categories() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const navType = useNavigationType();
  // The choice lives in the address, so Back from a product, a refresh or a shared link returns to it
  const { cat: activePill, sub: activeSubPill } = chosenCategory(searchParams);
  const choose = (choice) => setSearchParams(withChoice(searchParams, choice), { replace: true });
  const setActiveSubPill = (name) => choose({ sub: name });

  const { products = [], subCategories = [], productsLoading, catalogFailed } = useStorefront();
  const { region } = useRegion();
  const [searchQuery, setSearchQuery] = useState("");
  const productsSectionRef = useRef(null);

  const scrollToProducts = () => {
    if (productsSectionRef.current) {
      // Calculate smooth scroll offset so the category title is clearly visible below fixed/sticky navigation
      const yOffset = -70;
      const element = productsSectionRef.current;
      const y = element.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
    }
  };

  const handleSelectCategory = (catName, shouldScroll = true) => {
    choose({ cat: catName });
    if (shouldScroll) {
      setTimeout(() => {
        scrollToProducts();
      }, 50);
    }
  };

  // Arriving by a link like /categories?cat=Cement: scroll to its products.
  // Not on Back (POP), and not for a choice made on this page (REPLACE), which scrolls itself.
  useEffect(() => {
    if (navType !== "PUSH" || !searchParams.get("cat")) return undefined;
    const timer = setTimeout(scrollToProducts, 250);
    return () => clearTimeout(timer);
  }, [searchParams, navType]);

  const handleSearch = (e) => {
    e.preventDefault();
    navigate(searchQuery ? `/search?q=${encodeURIComponent(searchQuery)}` : "/search");
  };

  // Real Database products filtered by district
  const districtProducts = useMemo(() => {
    const map = new Map();
    products.forEach((p) => {
      if (p.approvalStatus !== "APPROVED") return;

      const activeRegName = (region?.name || "Varanasi").toLowerCase().trim();
      const pRegName = (p.regionName || p.districtName || p.vendor?.region?.name || "varanasi").toLowerCase().trim();

      const matches = pRegName === activeRegName || pRegName.includes(activeRegName) || activeRegName.includes(pRegName);
      if (!matches) return;

      const isSusp =
        p.isVendorSuspended === true ||
        p.vendor?.status === "SUSPENDED" ||
        p.vendorStatus === "SUSPENDED" ||
        p.isActive === false;

      const key = `${(p.name || "").toLowerCase()}_${p.vendorId || ""}`;
      if (!map.has(key)) {
        map.set(key, {
          ...p,
          isVendorSuspended: Boolean(isSusp),
          price: (p.price !== undefined && p.price !== null && !isNaN(Number(p.price)))
            ? Math.round(Number(p.price))
            : Math.round(Number(p.suggestedPrice || 100) * (region?.priceFactor || 1)),
        });
      }
    });
    return availableFirst(Array.from(map.values()));
  }, [products, region]);

  // Strict Category Filter — Only show products matching selected category!
  const filteredCategoryProducts = useMemo(() => {
    if (!districtProducts || districtProducts.length === 0) return [];
    if (!activePill || activePill === "All" || activePill === "More") return districtProducts;

    const target = activePill.toLowerCase().trim();
    return districtProducts.filter((p) => {
      const cat = (p.categoryName || p.category || p.masterProduct?.category?.name || "").toLowerCase();
      const name = (p.name || "").toLowerCase();
      const brand = (p.brand || "").toLowerCase();

      if (target === "cement") {
        return cat.includes("cement") || name.includes("cement") || brand.includes("ultratech") || brand.includes("ambuja") || brand.includes("acc") || brand.includes("jk");
      }
      if (target === "paints" || target === "paint") {
        return cat.includes("paint") || name.includes("paint") || name.includes("royale") || name.includes("emulsion") || brand.includes("asian") || brand.includes("berger") || brand.includes("nerolac");
      }
      if (target === "steel" || target === "rebars") {
        return cat.includes("steel") || cat.includes("tmt") || cat.includes("rebar") || name.includes("steel") || name.includes("tmt") || name.includes("bar") || brand.includes("tata") || brand.includes("jsw") || brand.includes("jindal");
      }
      if (target === "plumbing") {
        return cat.includes("plumb") || cat.includes("pipe") || name.includes("pipe") || name.includes("tap") || name.includes("faucet") || brand.includes("astral") || brand.includes("supreme") || brand.includes("ashirvad");
      }
      if (target === "electrical") {
        return cat.includes("electr") || cat.includes("wire") || name.includes("wire") || name.includes("switch") || name.includes("bulb") || brand.includes("havells") || brand.includes("polycab");
      }
      if (target === "sanitary") {
        return cat.includes("sanitar") || cat.includes("bath") || name.includes("toilet") || name.includes("basin") || name.includes("sink") || brand.includes("cera") || brand.includes("jaquar") || brand.includes("hindware");
      }
      if (target === "hardware") {
        return cat.includes("hardware") || cat.includes("tool") || name.includes("drill") || name.includes("screw") || name.includes("lock") || name.includes("hammer") || brand.includes("bosch") || brand.includes("stanley");
      }
      if (target === "tiles") {
        return cat.includes("tile") || cat.includes("ceramic") || name.includes("tile") || brand.includes("kajaria") || brand.includes("somany") || brand.includes("johnson");
      }
      if (target === "sand & gitti") return isSandGitti(cat);

      return cat.includes(target) || name.includes(target) || brand.includes(target);
    });
  }, [districtProducts, activePill]);

  const getProductSubCat = (p) =>
    p.subCategoryName ||
    p.masterProduct?.subCategoryName ||
    inferSubCategoryName(activePill !== "All" ? activePill : p.categoryName, p) ||
    "";

  const availableSubCategories = useMemo(() => {
    if (!activePill || activePill === "All" || activePill === "More") return [];
    const baseList = getSubCategoriesForCategory(activePill, subCategories);
    const seen = new Set(baseList.map((n) => n.toLowerCase()));
    const combined = [...baseList];

    filteredCategoryProducts.forEach((p) => {
      const sc = getProductSubCat(p);
      if (sc && !seen.has(sc.toLowerCase())) {
        seen.add(sc.toLowerCase());
        combined.push(sc);
      }
    });

    const withCounts = combined.map((name) => {
      const count = filteredCategoryProducts.filter(
        (p) => getProductSubCat(p).toLowerCase() === name.toLowerCase()
      ).length;
      return { name, count };
    });
    return availableFirst(withCounts, (sub) => sub.count > 0);
  }, [activePill, subCategories, filteredCategoryProducts]);

  const displayedProducts = useMemo(() => {
    if (!activeSubPill || activeSubPill === "All") return filteredCategoryProducts;
    const targetSub = activeSubPill.toLowerCase().trim();
    return filteredCategoryProducts.filter(
      (p) => getProductSubCat(p).toLowerCase().trim() === targetSub
    );
  }, [filteredCategoryProducts, activeSubPill]);

  // Dynamic counts for each of the category cards from live database + All option
  const dynamic8Cards = useMemo(() => {
    const allCard = {
      name: "All",
      isAll: true,
      count: (districtProducts || []).length,
      countLabel: countLabel((districtProducts || []).length, "product"),
      isComingSoon: false,
    };

    const list = category8Grid.map((c) => {
      const target = c.name.toLowerCase().trim();
      const count = (districtProducts || []).filter((p) => {
        const cat = (p.categoryName || p.category || p.masterProduct?.category?.name || "").toLowerCase();
        const name = (p.name || "").toLowerCase();
        const brand = (p.brand || "").toLowerCase();
        if (target === "cement") return cat.includes("cement") || name.includes("cement") || brand.includes("ultratech");
        if (target === "paints") return cat.includes("paint") || name.includes("paint") || brand.includes("asian");
        if (target === "steel") return cat.includes("steel") || cat.includes("tmt") || name.includes("steel");
        if (target === "plumbing") return cat.includes("plumb") || cat.includes("pipe") || name.includes("pipe");
        if (target === "electrical") return cat.includes("electr") || cat.includes("wire");
        if (target === "sanitary") return cat.includes("sanitar") || cat.includes("bath");
        if (target === "hardware") return cat.includes("hardware") || cat.includes("tool");
        if (target === "tiles") return cat.includes("tile") || cat.includes("ceramic");
        if (target === "sand & gitti") return isSandGitti(cat);
        return cat.includes(target) || name.includes(target);
      }).length;

      return {
        ...c,
        count,
        countLabel: count > 0 ? countLabel(count, "product") : "Coming soon",
        isComingSoon: count === 0,
      };
    });

    return [allCard, ...availableFirst(list, (c) => !c.isComingSoon)];
  }, [districtProducts]);

  return (
    <div data-storefront className="min-h-screen bg-[#F8FAFC] font-sans w-full max-w-full overflow-x-clip flex flex-col justify-between">
      <div className="hidden lg:block">
        <Navbar />
      </div>

      <MobileHeader title="Categories">
        <SearchField value={searchQuery} onChange={setSearchQuery} onSubmit={handleSearch} />
      </MobileHeader>

      <main className={`bc-fade-in max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4 sm:pt-6 ${Capacitor.isNativePlatform() ? "pb-24" : "pb-10"} lg:pb-12 space-y-7 flex-1`}>
        <section className="space-y-3">
          <SectionHeader title="Shop by category" />

          <div className="grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-10 gap-2 sm:gap-3" role="listbox" aria-label="Categories">
            {dynamic8Cards.map((c) => {
              const isSelected = activePill.toLowerCase() === c.name.toLowerCase();
              const isComingSoon = c.isComingSoon;

              return (
                <button
                  key={c.name}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelectCategory(c.name)}
                  className={`group flex min-h-[108px] cursor-pointer flex-col items-center rounded-2xl p-2 pt-2.5 text-center transition-[box-shadow,background-color] duration-200 active:scale-[0.97] ${
                    isSelected
                      ? "bg-brand-50 ring-2 ring-brand-500"
                      : isComingSoon
                      ? "bg-slate-50 ring-1 ring-slate-200/70"
                      : "bg-white ring-1 ring-slate-200/80 hover:ring-slate-300 hover:shadow-[0_10px_24px_-16px_rgba(15,23,42,0.35)]"
                  }`}
                >
                  <span
                    className={`mb-2 flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full sm:h-14 sm:w-14 ${
                      c.isAll ? (isSelected ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600") : isComingSoon ? "bg-slate-100 opacity-60 grayscale" : "bg-slate-50"
                    }`}
                  >
                    {c.isAll ? (
                      <GridIcon className="h-6 w-6" />
                    ) : (
                      <img
                        src={c.img}
                        alt=""
                        className="h-full w-full rounded-full object-cover transition-transform duration-300 group-hover:scale-105"
                        onError={(e) => {
                          e.target.src = resolveCategoryBubbleImage(c.name);
                        }}
                      />
                    )}
                  </span>
                  <span
                    className={`line-clamp-2 text-xs font-medium leading-tight ${
                      isSelected ? "text-brand-800" : isComingSoon ? "text-slate-500" : "text-navy-950"
                    }`}
                  >
                    {c.name}
                  </span>
                  <span className={`mt-0.5 text-[11px] leading-tight ${isComingSoon ? "text-slate-400" : "text-slate-500"} tabular-nums`}>
                    {isComingSoon ? "Soon" : c.countLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section ref={productsSectionRef} id="products-section" className="space-y-3 scroll-mt-20">
          <SectionHeader
            title={activePill === "All" ? "All products" : activeSubPill !== "All" ? `${activePill} · ${activeSubPill}` : activePill}
            badge={
              !productsLoading && displayedProducts.length > 0 ? (
                <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
                  {displayedProducts.length}
                </span>
              ) : null
            }
          />
          {activePill !== "All" && (
            <div className="space-y-2 -mt-1">
              {availableSubCategories.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1" role="tablist" aria-label="Subcategories">
                  <button
                    type="button"
                    onClick={() => setActiveSubPill("All")}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                      activeSubPill === "All"
                        ? "bg-navy-950 text-white shadow-xs"
                        : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    All ({filteredCategoryProducts.length})
                  </button>
                  {availableSubCategories.map((sub) => {
                    const isSubActive = activeSubPill.toLowerCase() === sub.name.toLowerCase();
                    return (
                      <button
                        key={sub.name}
                        type="button"
                        onClick={() => setActiveSubPill(sub.name)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                          isSubActive
                            ? "bg-brand-600 text-white shadow-xs"
                            : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        {sub.name} {sub.count > 0 ? `(${sub.count})` : ""}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleSelectCategory("All", false)}
                  className="inline-flex h-7 items-center gap-1.5 rounded-full bg-white px-3 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200 transition-colors hover:bg-slate-50 cursor-pointer"
                >
                  {activePill}
                  <CloseIcon className="h-3.5 w-3.5 text-slate-400" />
                  <span className="sr-only">Clear category filter</span>
                </button>
                {activeSubPill !== "All" && (
                  <button
                    type="button"
                    onClick={() => setActiveSubPill("All")}
                    className="inline-flex h-7 items-center gap-1.5 rounded-full bg-brand-50 px-3 text-[11px] font-semibold text-brand-700 ring-1 ring-brand-200 transition-colors hover:bg-brand-100 cursor-pointer"
                  >
                    {activeSubPill}
                    <CloseIcon className="h-3.5 w-3.5 text-brand-500" />
                  </button>
                )}
              </div>
            </div>
          )}

          {activePill.toLowerCase() === "steel" && <MartCard />}

          {productsLoading ? (
            <ProductGridSkeleton />
          ) : catalogFailed && products.length === 0 ? (
            <CatalogRetry />
          ) : displayedProducts.length === 0 ? (
            <div className="rounded-2xl bg-white ring-1 ring-slate-200/80">
              <EmptyState
                icon={PackageIcon}
                title={activeSubPill !== "All" ? `No ${activeSubPill} products found` : `${activePill} is coming soon`}
                description={
                  activeSubPill !== "All"
                    ? `Try viewing all ${activePill.toLowerCase()} products or check another subcategory.`
                    : `We're adding verified ${activePill.toLowerCase()} suppliers in ${region?.name || "your district"}.`
                }
                actionLabel={activeSubPill !== "All" ? `Show all ${activePill}` : "Browse all products"}
                onAction={() => (activeSubPill !== "All" ? setActiveSubPill("All") : handleSelectCategory("All", false))}
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3 lg:gap-4">
              {displayedProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </section>
      </main>
      {!Capacitor.isNativePlatform() && <Footer />}
    </div>
  );
}
