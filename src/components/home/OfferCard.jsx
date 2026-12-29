import { useState } from "react";
import { Link } from "react-router-dom";
import TinSheet from "../paint/TinSheet";
import { MinusIcon, PlusIcon } from "../ui/Icons";
import ProductPhoto from "../ui/ProductPhoto";
import useProductCard from "../useProductCard";
import { brandOf } from "../../utils/cardFacts";
import { rupees } from "../../utils/priceDisplay";

export const OFFER_GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-6";
const PHOTO_WIDTHS = [160, 240, 360, 480];
const BUTTON =
  "flex h-10 w-full cursor-pointer select-none items-center justify-center gap-1 rounded-xl border border-brand-600/80 bg-white text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 active:scale-[0.98] sm:h-9";
const STEP = "flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-white/15 active:bg-white/25 sm:h-8 sm:w-8";

/** A product on the landing page: a white card with the photo, the price and a button. The other pages use ProductCard. */
export default function OfferCard({ product }) {
  const { facts, choice, byTin, qty, add, more, less } = useProductCard(product);
  const [picking, setPicking] = useState(false);
  const forScreenReaders = (text) => <span className="sr-only"> {text}</span>;

  let button;
  if (choice) button = <Link to={`/product/${product.id}`} className={BUTTON}>{choice.short}{forScreenReaders(`of ${product.name}`)}</Link>;
  else if (byTin) {
    button = (
      <button type="button" onClick={() => setPicking(true)} className={BUTTON}>
        Select{forScreenReaders(`a tin size of ${product.name}`)}
        {qty > 0 && <span className="ml-0.5 rounded-full bg-brand-600 px-1.5 text-[11px] leading-[18px] text-white tabular-nums">{qty} in cart</span>}
      </button>
    );
  } else if (qty > 0) {
    button = (
      <div role="group" aria-label={`${qty} in cart`} className="flex h-10 select-none items-center justify-between rounded-xl bg-brand-600 p-0.5 text-white sm:h-9">
        <button type="button" onClick={less} aria-label="Decrease quantity" title="Decrease quantity" className={STEP}><MinusIcon className="h-4 w-4" strokeWidth={2.2} /></button>
        <span className="min-w-8 text-center text-sm font-semibold tabular-nums">{qty}</span>
        <button type="button" onClick={more} aria-label="Increase quantity" title="Increase quantity" className={STEP}><PlusIcon className="h-4 w-4" strokeWidth={2.2} /></button>
      </div>
    );
  } else button = <button type="button" onClick={add} className={BUTTON}><PlusIcon className="h-4 w-4" strokeWidth={2.2} /> Add{forScreenReaders(`${product.name} to cart`)}</button>;

  return (
    <div className="group flex min-w-0 flex-col rounded-2xl bg-white ring-1 ring-slate-200/80 transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-18px_rgba(15,23,42,0.35)] hover:ring-slate-300">
      <Link to={`/product/${product.id}`} className="block rounded-t-2xl">
        <span className="relative block aspect-square overflow-hidden rounded-t-2xl border-b border-slate-100 p-3">
          <ProductPhoto product={product} widths={PHOTO_WIDTHS} sizes="(min-width: 1280px) 150px, (min-width: 768px) 22vw, (min-width: 640px) 30vw, 42vw" className="h-full w-full object-contain transition-transform duration-300 ease-out group-hover:scale-[1.03]" />
          {facts.off > 0 && <span className="absolute left-2 top-2 rounded-full bg-emerald-700 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">{facts.off}% off</span>}
        </span>
        <span className="block px-3 pt-2.5">
          <span className="block min-h-4 truncate text-xs leading-4 text-slate-500">{brandOf(product) || product.categoryName}</span>
          <h3 className="mt-0.5 line-clamp-2 min-h-10 text-[13px] font-medium leading-5 text-navy-950 sm:text-sm sm:leading-5">{product.name}</h3>
        </span>
      </Link>

      <div className="flex flex-1 flex-col justify-end px-3 pb-3 pt-2">
        <p className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          {facts.from && <span className="text-xs text-slate-500">From</span>}
          <span className="text-base font-semibold tracking-tight text-navy-950 tabular-nums">₹{rupees(facts.price)}</span>
          <span className="text-xs text-slate-500">/ {facts.unit}</span>
        </p>
        {/* Always takes its line, so prices and buttons line up across a row */}
        <p className="mb-2.5 mt-0.5 h-4 text-xs leading-4 text-slate-500 tabular-nums">{facts.mrp > 0 && <s aria-label={`MRP ₹${rupees(facts.mrp)}`}>₹{rupees(facts.mrp)}</s>}</p>
        {button}
      </div>
      {byTin && <TinSheet product={product} open={picking} onClose={() => setPicking(false)} />}
    </div>
  );
}

/** The same shape while the products are on their way */
export function OfferSkeleton() {
  return (
    <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200/80">
      <div className="bc-skeleton aspect-square w-full rounded-xl" />
      <div className="bc-skeleton mt-5 h-3 w-1/3 rounded" />
      <div className="bc-skeleton mt-2 h-3.5 w-4/5 rounded" />
      <div className="bc-skeleton mt-8 h-4 w-1/2 rounded" />
      <div className="bc-skeleton mt-7 h-10 w-full rounded-xl sm:h-9" />
    </div>
  );
}
