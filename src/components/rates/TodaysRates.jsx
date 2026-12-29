import { Link } from "react-router-dom";
import ProductPhoto from "../ui/ProductPhoto";
import { ChevronRightIcon } from "../ui/Icons";
import { HINDI } from "../../data/hindiWords";
import { countLabel } from "../../utils/priceDisplay";
import { boardRate } from "../../utils/rates";

const PHOTO_WIDTHS = [120, 240, 400];
// A phone shows a list, a wide screen one bay per material, like the bays of a building material yard
const BAYS = "lg:grid lg:auto-cols-fr lg:grid-flow-col";

/**
 * What each main material costs here today, on a painted rate board. materials: utils/rates.js. status: the date, or what
 * is happening with the rates. Every rate is the lowest one, and leads to everything on sale in that material.
 */
export default function TodaysRates({ materials, district, status, loading }) {
  return (
    <section data-testid="todays-rates" aria-labelledby="todays-rates-title" className="overflow-hidden bg-navy-950 text-white sm:rounded-3xl lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)]">
      <header className="flex items-end justify-between gap-4 bg-brand-600 px-4 pb-3.5 pt-4 sm:px-6 lg:flex-col lg:items-start lg:justify-start lg:px-6 lg:pb-7 lg:pt-7 xl:px-7 xl:pt-8">
        <div className="min-w-0">
          <p lang="hi" aria-hidden="true" className="hindi whitespace-nowrap text-[38px] leading-[1.15] lg:whitespace-normal lg:text-[56px] lg:leading-[1.08] xl:text-[68px]">{HINDI.todaysRate}</p>
          <h1 id="todays-rates-title" className="display mt-0.5 text-[21px] lg:mt-3 lg:text-[26px] xl:text-[30px]">Today's rates in {district}</h1>
        </div>
        <p role="status" className="shrink-0 pb-0.5 text-[13px] leading-snug text-brand-100 lg:pb-0 lg:text-[15px]">{status}</p>
      </header>

      <ul className={`divide-y divide-white/10 lg:divide-x lg:divide-y-0 ${BAYS}`} aria-busy={loading || undefined}>
        {loading ? [1, 2, 3, 4, 5].map((n) => <LoadingBay key={n} />) : materials.map((m) => <Bay key={m.key} material={m} />)}
      </ul>
    </section>
  );
}

function Bay({ material: m }) {
  const { product, rate, min } = m.offers[0];
  return (
    <li className="min-w-0">
      <Link
        to={m.to}
        className="group flex h-full items-center gap-3.5 px-4 py-2.5 transition-colors hover:bg-white/[0.05] active:bg-white/[0.08] sm:px-6 lg:flex-col lg:items-stretch lg:gap-0 lg:p-4 lg:pb-5"
      >
        <span className="block h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-cement-100 lg:h-auto lg:w-full lg:rounded-2xl">
          <ProductPhoto
            product={product} widths={PHOTO_WIDTHS} sizes="(min-width: 1024px) 150px, 56px" width="150" height="150" loading="eager"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05] lg:aspect-square"
          />
        </span>
        <span className="min-w-0 flex-1 lg:mt-4 lg:flex-none">
          <span className="flex items-baseline gap-2 lg:flex-col lg:gap-1.5 xl:flex-row xl:justify-between xl:gap-2">
            <span className="display text-[21px] lg:text-[23px]">{m.name}</span>
            <span lang="hi" className="hindi text-[17px] leading-none text-brand-300 lg:text-[19px]">{m.hindi}</span>
          </span>
          <span className="mt-1 block text-[13px] leading-tight text-slate-300 tabular-nums lg:hidden">
            {countLabel(m.count, "product")}{min && `, min ${min}`}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end lg:mt-3 lg:items-start">
          <span className="rate text-[34px] lg:text-[52px]">{boardRate(rate)}</span>
          <span className="text-xs leading-tight text-slate-300 lg:mt-0.5 lg:text-sm">per {m.unitName}</span>
        </span>
        <span className="mt-3 hidden text-[13px] leading-snug text-slate-300 tabular-nums lg:block">
          {min && <span className="block">Minimum {min}</span>}
          {countLabel(m.count, "product")}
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
