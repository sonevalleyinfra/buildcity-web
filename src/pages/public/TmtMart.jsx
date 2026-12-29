import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import RegionPicker from "../../components/RegionPicker";
import MobileHeader from "../../components/ui/MobileHeader";
import EmptyState from "../../components/ui/EmptyState";
import CatalogRetry from "../../components/CatalogRetry";
import { AlertIcon, ChevronDownIcon, ChevronRightIcon, PinIcon, SearchIcon, StoreIcon } from "../../components/ui/Icons";
import SpecPicker from "../../components/mart/SpecPicker";
import BrandRows from "../../components/mart/BrandRows";
import RateBoard from "../../components/mart/RateBoard";
import CompareSheet, { MAX_COMPARED } from "../../components/mart/CompareSheet";
import TmtGuide from "../../components/mart/TmtGuide";
import { LoadBar, LoadPanel } from "../../components/mart/MartLoad";
import useTmtMart from "../../components/mart/useTmtMart";
import { MARTS } from "../../config/marts";
import { useStorefront } from "../../context/AdminContext";
import { useCart } from "../../context/CartContext";
import { HINDI } from "../../data/hindiWords";
import { countLabel, rupees } from "../../utils/priceDisplay";
import { isLoose, round2 } from "../../utils/steelPricing";
import { isTmtItem } from "../../utils/tmtCart";
import { tmtShortfalls } from "../../utils/martMinimum";
import usePageTitle from "../../utils/usePageTitle";
import { brandCount, compareBrands, gradeName, gradesOf, lineProblem, shopStockKg, sizesOf, stockLeft } from "../../utils/martListings";

// The load is the TMT part of the cart: there is no second basket
function useLoad(listings, mart, districtName) {
  const { items, tmtVendors: sizedVendors, hasRegionMismatch, cartRegionName, addTmt, updateQty, removeItem } = useCart();
  // Sand and gitti in the cart are priced the same way but are not part of the TMT load
  const tmtVendors = sizedVendors.filter((v) => !v.loose);
  const lines = items.filter((i) => isTmtItem(i) && !isLoose(i.tmt)).map((line, _, all) => ({ ...line, problem: lineProblem(line, all, listings, districtName) }));
  const hasProblems = lines.some((i) => i.problem);
  // The cart holds another district's rates; only the cart page can move them over
  const otherDistrict = hasRegionMismatch ? cartRegionName : null;
  const goods = round2(lines.reduce((sum, i) => sum + i.price * i.qty, 0));
  const delivery = tmtVendors.reduce((sum, v) => sum + v.charge, 0);
  const shortfalls = tmtShortfalls(tmtVendors, mart);
  return {
    lines,
    shops: tmtVendors,
    shortfalls,
    goods,
    delivery,
    total: Math.round(goods + delivery),
    kg: round2(tmtVendors.reduce((sum, v) => sum + v.kg, 0)),
    districtName,
    otherDistrict,
    hasProblems,
    ready: lines.length > 0 && shortfalls.length === 0 && !hasProblems && !otherDistrict,
    lineFor: (id) => lines.find((i) => i.id === id),
    leftOf: (product) => stockLeft(product, lines),
    leftOfLine: (line) => {
      const product = listings.find((p) => p.id === line.productId);
      return product ? stockLeft(product, lines) : 0;
    },
    add: addTmt,
    setQty: updateQty,
    remove: removeItem,
  };
}

/** TMT Mart: every brand's rates side by side, and one load that mixes them */
export default function TmtMart() {
  const { mart, listings, region, loading } = useTmtMart();
  const { products, catalogFailed } = useStorefront();
  const { items, syncPrices } = useCart();
  const districtName = region?.name || "your district";
  usePageTitle(`${MARTS.tmt.name}, TMT rates in ${districtName}`);
  const load = useLoad(listings, mart, districtName);
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  // Steel rates change often: always show the shop's current ones
  useEffect(() => {
    syncPrices(products);
  }, [products, items, syncPrices]);

  // Also kept in the address, so the choice survives a visit to a product page. The address follows a moment later.
  const [picked, setPicked] = useState(() => ({ grade: params.get("grade"), mm: Number(params.get("mm")) }));
  const choose = (key, value) => {
    setPicked((p) => ({ ...p, [key]: value }));
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const grades = useMemo(() => gradesOf(listings), [listings]);
  const grade = grades.includes(picked.grade) ? picked.grade : null;
  const shown = useMemo(() => (grade ? listings.filter((p) => gradeName(p.grade) === grade) : listings), [listings, grade]);
  const sizes = useMemo(() => sizesOf(shown), [shown]);
  const mm = sizes.includes(picked.mm) ? picked.mm : sizes.includes(12) ? 12 : sizes[0];

  const isOpen = Boolean(mart?.isActive);
  const hasBoard = isOpen && listings.length > 0;
  const shops = [...new Map(listings.map((p) => [p.vendorId, p.vendorName])).entries()];
  const lowShops = hasBoard ? shops.map(([id, name]) => ({ id, name, kg: Math.floor(shopStockKg(listings, id)) })).filter((s) => s.kg < mart.minQty) : [];
  const offers = hasBoard ? compareBrands(shown, mm, mart.minQty) : [];

  // The comparison is its own step in the history, so the phone's Back button closes it
  const compareOptions = [...offers.map((o) => o.product), ...listings.filter((p) => !offers.some((o) => o.product.id === p.id))];
  const compared = [...new Set((params.get("compare") || "").split(","))].map((id) => listings.find((p) => p.id === id)).filter(Boolean).slice(0, MAX_COMPARED);
  const setCompared = (ids, options) => {
    const next = new URLSearchParams(params);
    next.set("compare", ids.join(","));
    setParams(next, options);
  };
  const closeCompare = () => (location.state?.openedCompare ? navigate(-1) : choose("compare", null));
  const compareButton = listings.length > 1 && (
    <button
      type="button" onClick={() => setCompared(compareOptions.slice(0, 2).map((p) => p.id), { state: { openedCompare: true } })}
      className="inline-flex h-11 shrink-0 items-center rounded-xl bg-cement-100 px-4 text-sm font-semibold text-navy-950 transition-colors hover:bg-cement-200 active:scale-[0.98] cursor-pointer"
    >
      Compare brands
    </button>
  );

  const districtPicker = (
    <RegionPicker
      className="inline-flex min-h-11 cursor-pointer items-center"
      trigger={(_region, canChoose) => (
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-navy-950">
          <PinIcon className="h-4 w-4 text-brand-600" />
          {districtName}
          {canChoose && <ChevronDownIcon className="h-3.5 w-3.5 text-slate-400" strokeWidth={2.2} />}
        </span>
      )}
    />
  );

  let content;
  if (loading && !hasBoard) content = <MartSkeleton />;
  else if (catalogFailed && !hasBoard) content = <CatalogRetry />;
  else if (!mart) {
    content = (
      <EmptyState icon={AlertIcon} title={`${MARTS.tmt.name} couldn't be loaded`} description="Check your internet connection, then open this page again." actionLabel="See all steel" actionTo="/categories?cat=Steel" />
    );
  } else if (!isOpen) {
    content = (
      <EmptyState icon={StoreIcon} title={`${MARTS.tmt.name} isn't open yet`} description="You can still order steel from the Steel category." actionLabel="See all steel" actionTo="/categories?cat=Steel" />
    );
  } else if (!hasBoard) {
    content = (
      <EmptyState icon={StoreIcon} title={`No TMT on sale in ${districtName} yet`} description="Choose another district, or see the other steel products." actionLabel="See all steel" actionTo="/categories?cat=Steel" />
    );
  } else {
    content = (
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-8">
        <div className="min-w-0 space-y-5">
          <SpecPicker grades={grades} grade={grade} onGrade={(g) => choose("grade", g)} sizes={sizes} mm={mm} onSize={(s) => choose("mm", s)} />
          {lowShops.map((s) => (
            <p key={s.id} className="flex items-start gap-2 rounded-2xl bg-amber-50 p-4 text-[13px] leading-snug text-amber-950 ring-1 ring-inset ring-amber-600/20 tabular-nums">
              <AlertIcon className="h-[18px] w-[18px] shrink-0 text-amber-700" />
              {s.name || "This shop"} has only {rupees(s.kg)} kg of TMT in stock, less than the {rupees(mart.minQty)} kg an order needs.
            </p>
          ))}
          <section className="space-y-2.5 lg:hidden" aria-label={`Brands in ${mm} mm`}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="display text-[22px] text-navy-950 tabular-nums">{countLabel(brandCount(offers.map((o) => o.product)), "brand")} in {mm} mm</h2>
              {compareButton}
            </div>
            <BrandRows offers={offers} mm={mm} basisKg={mart.minQty} showShop={shops.length > 1} load={load} />
          </section>
          <section className="hidden space-y-2.5 lg:block" aria-label="Rate board">
            <RateBoard listings={shown} sizes={sizes} mm={mm} basisKg={mart.minQty} showShop={shops.length > 1} load={load} />
            <div className="flex items-start justify-between gap-6">
              <p className="text-[13px] leading-snug text-slate-600 tabular-nums">
                Rates are per kg. Click one to add it to your load.{shown.length > 1 ? ` The smaller figure is the extra cost on ${rupees(mart.minQty)} kg compared with the lowest, before delivery.` : ""}
              </p>
              {compareButton}
            </div>
          </section>
          <TmtGuide sizes={sizesOf(listings)} />
        </div>
        <LoadPanel load={load} minQty={mart.minQty} />
      </div>
    );
  }

  return (
    <div data-storefront className="flex min-h-screen w-full max-w-full flex-col overflow-x-clip bg-white">
      <div className="hidden lg:block"><Navbar /></div>
      <MobileHeader
        title={MARTS.tmt.name} fallback="/" showBell={false}
        subtitle={<span lang="hi" className="hindi text-[14px]">{HINDI.tmt}</span>}
        actions={
          <Link to="/search" aria-label="Search materials" className="flex h-10 w-10 items-center justify-center rounded-xl text-navy-900 transition-colors hover:bg-cement-100">
            <SearchIcon className="h-[21px] w-[21px]" />
          </Link>
        }
      />

      <main className={`bc-fade-in mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 pt-4 sm:px-6 lg:space-y-8 lg:pb-20 lg:pt-6 ${hasBoard ? "pb-60" : "pb-24"}`}>
        <div>
          <nav aria-label="Breadcrumb" className="mb-6 hidden items-center gap-1.5 text-sm text-slate-600 lg:flex">
            <Link to="/" className="hover:text-navy-950">Home</Link>
            <ChevronRightIcon className="h-3.5 w-3.5 text-slate-400" />
            <Link to="/mart/steel" className="hover:text-navy-950">Steel & TMT Mart</Link>
            <ChevronRightIcon className="h-3.5 w-3.5 text-slate-400" />
            <span className="text-navy-950">{MARTS.tmt.name}</span>
          </nav>
          <div className="hidden items-baseline gap-4 lg:flex">
            <h1 className="display text-[52px] text-navy-950">{MARTS.tmt.name}</h1>
            <span lang="hi" className="hindi text-[34px] leading-none text-brand-600">{HINDI.tmt}</span>
          </div>
          {hasBoard ? (
            <p className="max-w-[60ch] text-pretty text-[15px] leading-snug text-slate-600 tabular-nums lg:mt-2 lg:text-base">
              Rates in {districtName}. Compare every brand, then mix brands and thicknesses in one load of {rupees(mart.minQty)} kg or more.
            </p>
          ) : districtPicker}
        </div>
        {content}
      </main>

      {hasBoard && compared.length > 1 && (
        <CompareSheet
          products={compared} options={compareOptions} showShop={shops.length > 1}
          onChange={(ids) => setCompared(ids, { replace: true, state: location.state })} onClose={closeCompare}
        />
      )}
      {hasBoard && <LoadBar load={load} minQty={mart.minQty} />}
      {!Capacitor.isNativePlatform() && <div className={hasBoard ? "hidden lg:block" : ""}><Footer /></div>}
    </div>
  );
}

function MartSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-busy="true" aria-label="Loading TMT rates">
      <div className="flex gap-2">{[1, 2, 3, 4, 5].map((n) => <div key={n} className="bc-skeleton h-[72px] w-[60px] shrink-0 rounded-xl" />)}</div>
      {[1, 2, 3].map((n) => <div key={n} className="bc-skeleton h-32 rounded-2xl" />)}
    </div>
  );
}
