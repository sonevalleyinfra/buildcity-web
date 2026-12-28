import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ChevronRightIcon } from "../ui/Icons";
import { useStorefront } from "../../context/AdminContext";
import { useRegion } from "../../context/RegionContext";
import { HINDI } from "../../data/hindiWords";
import { cldImage, cldSrcSet } from "../../utils/cloudinary";
import { findMart } from "../../utils/martMinimum";
import { countLabel } from "../../utils/priceDisplay";
import { cleanProductImage } from "../../utils/productImage";
import { boardRate, indiaDate, todaysRates } from "../../utils/rates";

const PHOTO_WIDTHS = [120, 240, 400];
// A phone shows a list, a wide screen one bay per material, like the bays of a building material yard
const BAYS = "lg:grid lg:auto-cols-fr lg:grid-flow-col";

/**
 * The top of the home page: what each main material costs here today, on a painted rate board.
 * Every rate is the lowest one a customer can order at right now, and leads to everything on sale in that material.
 */
export default function TodaysRates() {
  const { products, marts, productsLoading, catalogFailed } = useStorefront();
  const { region } = useRegion();
  const rates = useMemo(() => todaysRates(products, region, findMart(marts, "tmt")), [products, region, marts]);
  const district = region?.name || "Varanasi";
  const loading = productsLoading && rates.length === 0;
  // Rates kept from an earlier visit are on screen until the new ones are in: they get no date
  const status = catalogFailed ? "Couldn't check for new rates" : productsLoading ? "Checking today's rates" : indiaDate();

  if (!loading && rates.length === 0) return <NoRates district={district} />;

  return (
    <section data-testid="todays-rates" aria-labelledby="todays-rates-title" className="overflow-hidden bg-navy-950 text-white sm:rounded-3xl lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <header className="flex items-end justify-between gap-4 bg-brand-600 px-4 pb-3.5 pt-4 sm:px-6 lg:flex-col lg:items-start lg:justify-start lg:px-7 lg:pb-7 lg:pt-8">
        <div className="min-w-0">
          <p lang="hi" aria-hidden="true" className="hindi whitespace-nowrap text-[38px] leading-[1.15] lg:whitespace-normal lg:text-[68px] lg:leading-[1.08]">{HINDI.todaysRate}</p>
          <h1 id="todays-rates-title" className="display mt-0.5 text-[21px] lg:mt-3 lg:text-[30px]">Today's rates in {district}</h1>
        </div>
        <p role="status" className="shrink-0 pb-0.5 text-[13px] leading-snug text-brand-100 lg:pb-0 lg:text-[15px]">{status}</p>
        <p className="hidden text-[15px] leading-relaxed text-brand-100 lg:mt-auto lg:block">
          The lowest price you can order at, from shops in {district}.
        </p>
      </header>

      <ul className={`divide-y divide-white/10 lg:divide-x lg:divide-y-0 ${BAYS}`} aria-busy={loading || undefined}>
        {loading
          ? [1, 2, 3, 4, 5].map((n) => <LoadingBay key={n} />)
          : rates.map((r) => <Bay key={r.key} rate={r} />)}
      </ul>
    </section>
  );
}

function Bay({ rate: r }) {
  const photo = cleanProductImage(r.product);
  return (
    <li className="min-w-0">
      <Link
        to={r.to}
        className="group flex h-full items-center gap-3.5 px-4 py-2.5 transition-colors hover:bg-white/[0.05] active:bg-white/[0.08] sm:px-6 lg:flex-col lg:items-stretch lg:gap-0 lg:p-4 lg:pb-5"
      >
        <span className="block h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-cement-100 lg:h-auto lg:w-full lg:rounded-2xl">
          <img
            src={cldImage(photo, 400)}
            srcSet={cldSrcSet(photo, PHOTO_WIDTHS)}
            sizes="(min-width: 1024px) 150px, 56px"
            alt=""
            width="150"
            height="150"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05] lg:aspect-square"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.removeAttribute("srcset");
              e.currentTarget.src = cleanProductImage(null, r.product.categoryName, r.product.name);
            }}
          />
        </span>
        <span className="min-w-0 flex-1 lg:mt-4 lg:flex-none">
          <span className="flex items-baseline gap-2 lg:justify-between">
            <span className="display text-[21px] lg:text-[23px]">{r.name}</span>
            <span lang="hi" className="hindi text-[17px] leading-none text-brand-300 lg:text-[19px]">{r.hindi}</span>
          </span>
          <span className="mt-1 block text-[13px] leading-tight text-slate-300 tabular-nums lg:hidden">
            {countLabel(r.count, "product")}{r.min && `, min ${r.min}`}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end lg:mt-3 lg:items-start">
          <span className="rate text-[34px] lg:text-[52px]">{boardRate(r.rate)}</span>
          <span className="text-xs leading-tight text-slate-300 lg:mt-0.5 lg:text-sm">per {r.unitName}</span>
        </span>
        <span className="mt-3 hidden text-[13px] leading-snug text-slate-300 tabular-nums lg:block">
          {r.min && <span className="block">Minimum {r.min}</span>}
          {countLabel(r.count, "product")}
        </span>
        <ChevronRightIcon className="-ml-1.5 -mr-1 h-4 w-4 shrink-0 text-slate-400 lg:hidden" />
      </Link>
    </li>
  );
}

function LoadingBay() {
  return (
    <li className="flex items-center gap-3.5 px-4 py-2.5 sm:px-6 lg:block lg:p-4 lg:pb-5">
      <span className="block h-14 w-14 shrink-0 animate-pulse rounded-xl bg-white/10 lg:aspect-square lg:h-auto lg:w-full lg:rounded-2xl" />
      <span className="block h-5 w-24 animate-pulse rounded bg-white/10 lg:mt-4" />
      <span className="ml-auto block h-8 w-16 animate-pulse rounded bg-white/10 lg:ml-0 lg:mt-4 lg:h-11 lg:w-24" />
    </li>
  );
}

// No shop here sells any of the five yet (or nothing has loaded): say what the site is for instead of an empty board
function NoRates({ district }) {
  return (
    <section data-testid="todays-rates" className="bg-brand-600 px-5 py-9 text-white sm:rounded-3xl sm:px-8 lg:px-12 lg:py-14">
      <h1 className="display max-w-[18ch] text-[34px] lg:text-[52px]">Building material, delivered to your site in {district}</h1>
      <Link to="/categories" className="mt-6 inline-flex h-12 items-center rounded-xl bg-white px-5 text-[15px] font-semibold text-brand-700 transition-colors hover:bg-brand-50 active:scale-[0.98]">
        See what's on sale
      </Link>
    </section>
  );
}
