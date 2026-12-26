import { useState, useEffect, useMemo, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useStorefront } from "../../context/AdminContext";
import { useRegion } from "../../context/RegionContext";
import Navbar from "../../components/Navbar";
import Logo from "../../components/Logo";
import RegionPicker from "../../components/RegionPicker";
import NotificationPanel from "../../components/NotificationPanel";
import ProductCard from "../../components/ProductCard";
import Footer from "../../components/Footer";
import SiteReviewsSection from "../../components/SiteReviewsSection";
import { Capacitor } from "@capacitor/core";
import { constructionServices } from "../../data/servicesData";
import { renderServiceLogo } from "../../data/serviceIcons";
import ContactFab from "../../components/ContactFab";
import ShopByCategory from "../../components/ShopByCategory";
import { BRANDS } from "../../data/brands";
import { availableFirst, brandsToShow, isAvailable } from "../../utils/availability";
import { cldImage, cldSrcSet } from "../../utils/cloudinary";
import { discountPercent } from "../../utils/priceDisplay";
import { lowestPackRate } from "../../utils/productPacks";
import { lowestSize } from "../../utils/steelPricing";
import SectionHeader from "../../components/ui/SectionHeader";
import EmptyState from "../../components/ui/EmptyState";
import CatalogRetry from "../../components/CatalogRetry";
import {
  ArrowRightIcon,
  ChevronDownIcon,
  CloseIcon,
  PinIcon,
  SearchIcon,
  StarIcon,
  StoreIcon,
} from "../../components/ui/Icons";

const DEFAULT_BANNER_SLIDES = [
  {
    id: "b-1",
    tag: "",
    title: "",
    imageUrl: "https://res.cloudinary.com/lbwxvqmg/image/upload/v1788936739/buildcitybanner.jpg",
    targetUrl: "/categories",
  },
  {
    id: "b-2",
    tag: "",
    title: "",
    imageUrl: "https://res.cloudinary.com/lbwxvqmg/image/upload/v1788938503/banner3.png",
    targetUrl: "/categories",
  },
  {
    id: "b-3",
    tag: "",
    title: "",
    imageUrl: "https://res.cloudinary.com/pvzxcmsk/image/upload/v1791021553/banner_6.png.png",
    targetUrl: "/categories",
  },
];

// Banners are uploaded at full size; each screen is sent the width it needs.
// All slides load up front (they are small now) so none is blank when it slides in.
const BANNER_WIDTHS = [640, 960, 1280, 1920];
const FALLBACK_BANNER = "https://res.cloudinary.com/pvzxcmsk/image/upload/v1791020539/banner_5.png.png";

export default function Home() {
  const { user } = useAuth();
  const { region } = useRegion();
  const { products = [], productsLoading, catalogFailed, banners = [] } = useStorefront();
  const navigate = useNavigate();

  const activeSlides = useMemo(() => {
    const list = Array.isArray(banners)
      ? banners
          .filter((b) => b.isActive !== false)
          .sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0))
      : [];
    return list.length > 0 ? list : DEFAULT_BANNER_SLIDES;
  }, [banners]);

  const [slide, setSlide] = useState(0);

  useEffect(() => {
    if (slide >= activeSlides.length) {
      setSlide(0);
    }
  }, [activeSlides.length, slide]);
  const [searchQuery, setSearchQuery] = useState("");

  const touchStartX = useRef(null);
  const touchEndX = useRef(null);
  const isMouseDown = useRef(false);
  const mouseStartX = useRef(null);

  const liveVendorApproved = products
    .filter((p) => {
      if (p.approvalStatus !== "APPROVED" && p.approvalStatus !== undefined) return false;
      const activeRegName = (region?.name || "Varanasi").toLowerCase().trim();
      const activeRegId = (region?.id || "").toLowerCase().trim();
      
      const pRegName = (p.regionName || p.districtName || p.vendor?.region?.name || "varanasi").toLowerCase().trim();
      const pRegId = (p.regionId || p.vendor?.regionId || "").toLowerCase().trim();

      const matchesById = activeRegId && pRegId && activeRegId === pRegId;
      const matchesByName = pRegName === activeRegName || pRegName.includes(activeRegName) || activeRegName.includes(pRegName);

      return matchesById || matchesByName;
    })
    .map((p) => {
      const isSusp = p.isVendorSuspended === true || p.vendor?.status === "SUSPENDED" || p.vendorStatus === "SUSPENDED" || p.isActive === false;
      return {
        ...p,
        isVendorSuspended: Boolean(isSusp),
        price: (p.price !== undefined && p.price !== null && !isNaN(Number(p.price)))
          ? Math.round(Number(p.price))
          : Math.round(Number(p.suggestedPrice || 100) * (region?.priceFactor || 1)),
      };
    });

  const liveDisplayProducts = useMemo(() => {
    if (!liveVendorApproved || liveVendorApproved.length === 0) return [];

    // Group products by category so Home always shows a balanced mix across categories
    // instead of consecutive rows in insertion (submittedOn) order.
    const buckets = new Map();
    liveVendorApproved.forEach((p) => {
      const catKey = (p.categoryName || p.category?.name || p.categoryId || "other")
        .toString()
        .trim()
        .toLowerCase();
      if (!buckets.has(catKey)) buckets.set(catKey, []);
      buckets.get(catKey).push(p);
    });

    const queues = Array.from(buckets.values());
    const mixed = [];
    let added = true;
    let idx = 0;
    while (added) {
      added = false;
      for (const q of queues) {
        if (idx < q.length) {
          mixed.push(q[idx]);
          added = true;
        }
      }
      idx += 1;
    }
    return availableFirst(mixed);
  }, [liveVendorApproved]);

  const topBrands = brandsToShow(BRANDS, liveVendorApproved);

  // The biggest saving a customer can actually get today, worked out the way the product card does
  const bestDiscount = useMemo(
    () =>
      liveDisplayProducts.filter(isAvailable).reduce((best, p) => {
        const size = p.tmt ? lowestSize(p.tmt) : null;
        const packRate = lowestPackRate(p);
        const price = size ? size.rate : packRate ? packRate.price : Number(p.price || 0);
        const mrp = size || packRate ? (size || packRate).mrp : Number(p.mrp || p.masterProduct?.mrp || 0);
        return Math.max(best, discountPercent(price, mrp) || 0);
      }, 0),
    [liveDisplayProducts]
  );

  const nextSlide = () => {
    setSlide((s) => (s + 1) % activeSlides.length);
  };

  const prevSlide = () => {
    setSlide((s) => (s - 1 + activeSlides.length) % activeSlides.length);
  };

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e) => {
    touchEndX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (!touchStartX.current || !touchEndX.current) return;
    const distance = touchStartX.current - touchEndX.current;
    if (distance > 40) {
      nextSlide();
    } else if (distance < -40) {
      prevSlide();
    }
    touchStartX.current = null;
    touchEndX.current = null;
  };

  const handleMouseDown = (e) => {
    isMouseDown.current = true;
    mouseStartX.current = e.clientX;
  };

  const handleMouseMove = (e) => {
    if (!isMouseDown.current) return;
    touchEndX.current = e.clientX;
  };

  const handleMouseUp = () => {
    if (!isMouseDown.current) return;
    isMouseDown.current = false;
    if (mouseStartX.current !== null && touchEndX.current !== null) {
      const distance = mouseStartX.current - touchEndX.current;
      if (distance > 40) {
        nextSlide();
      } else if (distance < -40) {
        prevSlide();
      }
    }
    mouseStartX.current = null;
    touchEndX.current = null;
  };

  useEffect(() => {
    const timer = setInterval(() => {
      setSlide((s) => (s + 1) % activeSlides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [activeSlides.length]);

  const handleSearch = (e) => {
    e.preventDefault();
    navigate(searchQuery ? `/search?q=${encodeURIComponent(searchQuery)}` : "/search");
  };

  return (
    <div data-storefront className="min-h-screen bg-[#F8FAFC] font-sans w-full max-w-full overflow-x-clip">
      {/* Desktop screen ke liye navbar */}
      <div className="hidden lg:block">
        <Navbar />
      </div>

      {/* Mobile screen ke liye sticky top header */}
      <div className="lg:hidden sticky top-0 z-30 w-full max-w-full bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        {/* Header row jisme logo, location picker aur login button hai */}
        <div className="px-3 pt-2 pb-1.5 flex items-center justify-between gap-2 w-full max-w-full">
          {/* Logo aur live district selector */}
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <Link to="/" className="active:scale-95 transition-transform shrink-0 flex items-center">
              <Logo size="sm" hideSubtitle={true} />
            </Link>

            <div className="h-4 w-px bg-slate-200 shrink-0" />

            <RegionPicker
              className="flex min-w-0 cursor-pointer"
              trigger={(r, canChoose) => (
                <div className={`flex h-9 items-center gap-1 rounded-lg px-1.5 group min-w-0 transition-colors ${canChoose ? "cursor-pointer hover:bg-slate-100" : ""}`}>
                  <PinIcon className="h-4 w-4 shrink-0 text-brand-600" />
                  <span className="font-semibold text-navy-950 text-[13px] leading-none truncate min-w-0 max-w-[140px]">
                    {r?.name || "Varanasi"}
                  </span>
                  {canChoose && <ChevronDownIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={2.2} />}
                </div>
              )}
            />
          </div>

          {/* Right side login aur notification button */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!user && (
              <Link
                to="/login"
                className="inline-flex h-9 items-center rounded-xl bg-navy-950 px-3.5 text-[13px] font-semibold text-white active:scale-[0.97] transition-transform shrink-0"
              >
                Log in
              </Link>
            )}

            <NotificationPanel className="relative flex h-10 w-10 items-center justify-center rounded-xl text-navy-900 hover:bg-slate-100 transition-colors cursor-pointer shrink-0" />
          </div>
        </div>

        {/* Search bar input box */}
        <form onSubmit={handleSearch} className="px-3 pb-2.5">
          <div className="w-full flex items-center gap-2.5 bg-slate-100 rounded-xl px-3.5 border border-transparent focus-within:border-brand-500 focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(234,88,12,0.10)] transition-[border-color,background-color,box-shadow] duration-150 h-11">
            <SearchIcon className="h-[18px] w-[18px] shrink-0 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search cement, TMT, brands…"
              aria-label="Search materials"
              className="w-full bg-transparent text-sm text-navy-950 outline-none placeholder:text-slate-500 min-w-0"
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery("")} aria-label="Clear search" className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:text-slate-600 shrink-0">
                <CloseIcon className="h-4 w-4" />
              </button>
            )}
          </div>
        </form>
      </div>

      <main className={`bc-fade-in max-w-6xl mx-auto px-4 pt-4 sm:pt-6 space-y-7 sm:space-y-9 ${
        Capacitor.isNativePlatform() ? "pb-24" : "pb-10"
      }`}>
        {/* 1. Hero banner slider (touch aur drag support ke saath) */}
        <div
          className="relative overflow-hidden rounded-2xl bg-slate-200 select-none group touch-pan-y flex flex-col"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          {/* Main banner image container (5:2 ratio) */}
          <div className="relative aspect-[5/2] sm:aspect-[5/2] w-full flex items-stretch cursor-grab active:cursor-grabbing touch-manipulation">
            {activeSlides.map((b, i) => (
              <div
                key={b.id || i}
                className="absolute inset-0 transition-all duration-700 ease-out overflow-hidden"
                style={{
                  opacity: slide === i ? 1 : 0,
                  transform: slide === i ? "translateX(0%) scale(1)" : i < slide ? "translateX(-5%) scale(0.98)" : "translateX(5%) scale(0.98)",
                  pointerEvents: slide === i ? "auto" : "none",
                }}
              >
                {/* Banner image aur category ka link */}
                <Link to={b.targetUrl || b.link || "/categories"} className="block w-full h-full relative group">
                  <img
                    src={cldImage(b.imageUrl || b.img, 1280)}
                    srcSet={cldSrcSet(b.imageUrl || b.img, BANNER_WIDTHS)}
                    sizes="(min-width: 1152px) 1120px, 100vw"
                    alt={b.tag || b.title || "Hero Banner"}
                    fetchPriority={i === 0 ? "high" : "low"}
                    decoding="async"
                    className="w-full h-full object-cover object-center group-hover:scale-[1.015] transition-transform duration-700 ease-out"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.removeAttribute("srcset");
                      e.currentTarget.src = cldImage(FALLBACK_BANNER, 1280);
                    }}
                  />
                  {/* Hover karne par halka sa brightness effect */}
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/5 transition-colors" />

                  {/* Banner ke upar title aur explore button */}
                  {(Boolean(b.tag?.trim()) || Boolean(b.title?.trim())) && (
                    <div className="absolute inset-x-0 bottom-0 px-3 py-2.5 sm:px-6 sm:py-3.5 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex items-center justify-between gap-2 z-10 pointer-events-none">
                      <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
                        {b.tag?.trim() && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-brand-600 text-white font-black text-[9px] sm:text-xs uppercase tracking-wider shadow-md shrink-0 border border-brand-500/60">
                            <span className="leading-none">{b.tag.trim()}</span>
                          </span>
                        )}
                        {b.title?.trim() && (
                          <p className="text-white font-black text-xs sm:text-base md:text-lg drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] truncate max-w-[140px] sm:max-w-xs md:max-w-md leading-tight">
                            {b.title.trim()}
                          </p>
                        )}
                      </div>

                      <span className="inline-flex items-center gap-1 px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl bg-white/95 hover:bg-white text-slate-950 font-black text-[10px] sm:text-xs shadow-md shrink-0 pointer-events-auto group-hover:bg-brand-600 group-hover:text-white transition-all active:scale-95">
                        <span>{(b.tag || b.title || "").toLowerCase().includes("book") ? "Book Now" : "Explore"}</span>
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="shrink-0 transition-transform group-hover:translate-x-0.5">
                          <path d="m9 18 6-6-6-6" />
                        </svg>
                      </span>
                    </div>
                  )}
                </Link>
              </div>
            ))}

            {/* Desktop ke liye left right next-prev buttons */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                prevSlide();
              }}
              aria-label="Previous slide"
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-navy-950 items-center justify-center backdrop-blur-md transition-all opacity-0 group-hover:opacity-100 active:scale-90 shadow-md border border-white/60 cursor-pointer"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                nextSlide();
              }}
              aria-label="Next slide"
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-navy-950 items-center justify-center backdrop-blur-md transition-all opacity-0 group-hover:opacity-100 active:scale-90 shadow-md border border-white/60 cursor-pointer"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>

            {/* Slider dots indicator */}
            <div className="absolute top-2.5 right-2.5 sm:top-3.5 sm:right-3.5 flex items-center gap-1.5 z-20 bg-black/35 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/20 shadow-sm">
              {activeSlides.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSlide(i)}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    slide === i ? "w-5 bg-white shadow-xs" : "w-1.5 bg-white/45 hover:bg-white/75"
                  }`}
                  aria-label={`Go to slide ${i + 1}`}
                />
              ))}
            </div>
          </div>
        </div>

        <ShopByCategory />

        {/* 2. Top brands: the ones on sale in this district first, the rest marked "Soon" */}
        <section className="space-y-3" data-testid="top-brands">
          <SectionHeader title="Top brands" linkTo="/categories" />

          {/* Always one line. On a wide desktop 14 brands fit; more than that scroll sideways. */}
          <div className="flex gap-3.5 sm:gap-5 lg:gap-2 overflow-x-auto pt-1 pb-2 no-scrollbar scroll-smooth px-1">
            {topBrands.map((b) => (
              <Link
                key={b.name}
                to={b.available ? `/search?q=${encodeURIComponent(b.search || b.name)}` : `/categories?cat=${encodeURIComponent(b.category)}`}
                className="w-[74px] sm:w-[84px] lg:w-[72px] shrink-0 flex flex-col items-center text-center group active:scale-[0.97] transition-transform"
              >
                <span
                  className={`flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-slate-200 transition-[transform,box-shadow] duration-200 select-none group-hover:-translate-y-0.5 group-hover:ring-slate-300 group-hover:shadow-[0_8px_18px_-8px_rgba(15,23,42,0.25)] sm:h-18 sm:w-18 lg:h-16 lg:w-16 ${
                    b.available ? "" : "opacity-60 grayscale"
                  }`}
                >
                  {b.logo ? (
                    <img src={b.logo} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-lg font-semibold text-navy-950">{b.name.slice(0, 2).toUpperCase()}</span>
                  )}
                </span>
                <span className={`mt-1.5 line-clamp-2 text-xs font-medium leading-tight ${b.available ? "text-slate-700 group-hover:text-navy-950" : "text-slate-500"}`}>
                  {b.name}
                </span>
                {!b.available && <span className="mt-0.5 text-[11px] leading-tight text-slate-400">Soon</span>}
              </Link>
            ))}
          </div>
        </section>

        {/* 2.5 Construction Services section (Direct Full-Page Navigation) */}
        <section className="space-y-3">
          <SectionHeader title="Construction services" linkTo="/services" />

          <div className="flex overflow-x-auto lg:grid lg:grid-cols-8 gap-2.5 sm:gap-3.5 pb-1 no-scrollbar scroll-smooth">
            {constructionServices.map((s) => (
              <Link
                key={s.id}
                to={`/services/${s.id}`}
                className="w-[96px] sm:w-28 lg:w-auto shrink-0 lg:shrink rounded-2xl p-2.5 flex flex-col items-center justify-between ring-1 ring-slate-200/80 hover:ring-slate-300 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-14px_rgba(15,23,42,0.35)] active:scale-[0.97] transition-[transform,box-shadow] duration-200 group min-h-[118px] sm:min-h-[135px] cursor-pointer select-none text-center"
                style={{ backgroundColor: s.cardBg || s.bg || "#F8FAFC" }}
              >
                <div className="w-full flex-1 flex items-center justify-center py-1">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)] flex items-center justify-center p-1.5 overflow-hidden">
                    {renderServiceLogo(s.id, "w-8 h-8 sm:w-9 sm:h-9 group-hover:scale-105 transition-transform duration-200") || (
                      <span className="text-2xl sm:text-3xl select-none">
                        {s.icon}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-center w-full pt-1">
                  <span className="text-xs sm:text-[13px] font-semibold text-navy-950 block truncate max-w-full leading-tight">
                    {s.shortName || s.name}
                  </span>
                  <span className="text-[11px] text-slate-500 block truncate leading-tight mt-0.5">
                    {s.subtitle}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>


        {/* 4. Best offers product list (mobile me 2 column grid) */}
        <section className="space-y-3">
          <SectionHeader
            title={`Best offers in ${region?.name || "Varanasi"}`}
            linkTo="/categories"
            badge={
              liveDisplayProducts.length > 0 ? (
                <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/15 tabular-nums">
                  {liveDisplayProducts.length} live
                </span>
              ) : null
            }
          />

          {productsLoading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-2.5 sm:gap-3 lg:gap-4" aria-busy="true" aria-label="Loading products">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div key={n} className="rounded-2xl bg-white p-2.5 ring-1 ring-slate-200/80">
                  <div className="bc-skeleton aspect-square w-full rounded-xl" />
                  <div className="bc-skeleton mt-3 h-3 w-1/3 rounded" />
                  <div className="bc-skeleton mt-2 h-3.5 w-4/5 rounded" />
                  <div className="bc-skeleton mt-4 h-4 w-1/2 rounded" />
                  <div className="bc-skeleton mt-3 h-9 w-full rounded-xl" />
                </div>
              ))}
            </div>
          ) : catalogFailed && products.length === 0 ? (
            <CatalogRetry />
          ) : liveDisplayProducts.length === 0 ? (
            <div className="rounded-2xl bg-white ring-1 ring-slate-200/80">
              <EmptyState
                icon={StoreIcon}
                title={`No products in ${region?.name || "Varanasi"} yet`}
                description="Local shops are being added. Please check back soon."
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-2.5 sm:gap-3 lg:gap-4">
              {liveDisplayProducts.slice(0, 12).map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </section>


        {/* 5.5 Verified Site Reviews / Builders Feedback Demo */}
        <section className="space-y-3">
          <SectionHeader
            title="What builders say"
            badge={
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-600/15 tabular-nums">
                <StarIcon className="h-3 w-3 text-amber-500" />
                4.7 / 5
              </span>
            }
          />

          <SiteReviewsSection />
        </section>

        {/* 7. Offers banner: shown only while something is actually discounted */}
        {bestDiscount > 0 && (
          <section className="bg-navy-950 rounded-2xl p-4 sm:p-6 text-white relative overflow-hidden flex items-center justify-between gap-4">
            <div className="min-w-0 z-10">
              <h3 className="text-base sm:text-lg font-semibold leading-tight">Exclusive deals</h3>
              <p className="text-sm text-slate-300 mt-1 mb-3.5">
                Up to {bestDiscount}% off MRP on selected products
              </p>
              <Link
                to="/categories"
                className="bg-white hover:bg-slate-100 text-navy-950 font-semibold text-sm h-10 px-4 rounded-xl active:scale-[0.98] transition-colors inline-flex items-center gap-1.5"
              >
                Explore offers
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </div>

            {/* Offer image (wider screens) aur discount badge */}
            <div className="flex shrink-0 items-center gap-2">
              <img
                src="/categories/cement.png"
                alt=""
                loading="lazy"
                className="hidden sm:block w-20 h-20 object-cover rounded-xl ring-1 ring-white/15"
              />
              <div className="flex w-14 h-14 rounded-full bg-brand-600 text-white flex-col items-center justify-center leading-none shrink-0">
                <span className="text-[10px] font-medium">up to</span>
                <span className="text-base font-bold tabular-nums">{bestDiscount}%</span>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Footer section (web pe dikhega, mobile app me hidden rahega) */}
      {!Capacitor.isNativePlatform() && <Footer />}

      {/* Help button: WhatsApp / call */}
      <ContactFab />
    </div>
  );
}