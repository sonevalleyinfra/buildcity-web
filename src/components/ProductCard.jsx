import { useState } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext";
import useTmtMinimum from "./mart/useTmtMinimum";
import TinSheet from "./paint/TinSheet";
import { MinusIcon, PlusIcon } from "./ui/Icons";
import { isAvailable } from "../utils/availability";
import { cardFacts } from "../utils/cardFacts";
import { cldImage, cldSrcSet } from "../utils/cloudinary";
import { tinsInCart, usesTinPicker } from "../utils/paintCart";
import { rupees } from "../utils/priceDisplay";
import { cleanProductImage } from "../utils/productImage";
import { isPackOnly } from "../utils/productPacks";
import { isLoose } from "../utils/steelPricing";

const PHOTO_WIDTHS = [240, 360, 480, 640];
const PLUS =
  "relative flex h-11 w-11 cursor-pointer select-none items-center justify-center rounded-xl bg-white text-brand-700 shadow-[0_1px_2px_rgba(15,23,42,0.12),0_4px_12px_rgba(15,23,42,0.14)] transition-colors hover:bg-brand-600 hover:text-white active:scale-[0.96]";
const PlusMark = () => <PlusIcon className="h-5 w-5" strokeWidth={2.2} />;

/**
 * A product on any shop page: the photo, its rate, its name. The whole card opens the product; the plus on the photo adds
 * it. What has to be chosen first (a thickness, a quantity, a tin) is chosen on the product page or in a sheet.
 */
export default function ProductCard({ product, className = "" }) {
  const { items, addItem, updateQty, removeItem } = useCart();
  const tmtMinKg = useTmtMinimum();
  const [picking, setPicking] = useState(false);
  if (!product) return null;

  const { tmt } = product;
  const available = isAvailable(product);
  const facts = cardFacts(product, { tmtMinKg });
  const isPaint = usesTinPicker(product);
  const qty = items.find((i) => i.id === product.id)?.qty || 0;
  const paintInCart = isPaint ? tinsInCart(items, product.id) : 0;
  const photo = cleanProductImage(product);

  const add = () =>
    addItem(
      {
        id: product.id,
        name: product.name,
        price: facts.price,
        mrp: facts.mrp || undefined, // so the cart summary shows the same MRP discount as the item row
        brand: product.brand,
        img: photo,
        vendorId: product.vendorId,
        vendorName: product.vendorName || "District Vendor",
        unit: product.unit,
        isVendorSuspended: false,
      },
      1
    );

  let action = null;
  if (!available) action = null;
  else if (tmt) {
    const what = isLoose(tmt) ? (facts.oneRate ? "a quantity" : "a size") : "a thickness";
    action = <Link to={`/product/${product.id}`} aria-label={`Choose ${what} of ${product.name}`} className={PLUS}><PlusMark /></Link>;
  } else if (isPackOnly(product)) {
    action = <Link to={`/product/${product.id}`} aria-label={`Select a quantity of ${product.name}`} className={PLUS}><PlusMark /></Link>;
  } else if (isPaint) {
    action = (
      <button type="button" onClick={() => setPicking(true)} aria-label={`Select a tin size of ${product.name}`} className={PLUS}>
        <PlusMark />
        {paintInCart > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1 text-[11px] font-semibold text-white ring-2 ring-white tabular-nums">
            {paintInCart}<span className="sr-only"> in cart</span>
          </span>
        )}
      </button>
    );
  } else if (qty > 0) {
    action = (
      <div className="flex h-11 select-none items-center rounded-xl bg-brand-600 text-white shadow-[0_4px_12px_rgba(15,23,42,0.18)]" aria-label={`${qty} in cart`} role="group">
        <Step label="Decrease quantity" onClick={() => (qty <= 1 ? removeItem(product.id) : updateQty(product.id, qty - 1))}><MinusIcon className="h-4 w-4" strokeWidth={2.2} /></Step>
        <span className="min-w-7 text-center text-sm font-semibold tabular-nums">{qty}</span>
        <Step label="Increase quantity" onClick={() => updateQty(product.id, qty + 1)}><PlusIcon className="h-4 w-4" strokeWidth={2.2} /></Step>
      </div>
    );
  } else {
    action = (
      <button type="button" onClick={add} aria-label={`Add ${product.name} to cart`} className={PLUS}>
        <PlusMark />
      </button>
    );
  }

  return (
    <div data-storefront className={`group relative flex min-w-0 flex-col ${className}`}>
      {/* The link comes first for keyboards and screen readers; the photo is placed above it */}
      <div className="order-2 pt-2.5">
        {/* A long unit goes to a second line; the MRP is left out where the first line has no room for it */}
        <p className="flex min-h-7 flex-wrap items-baseline gap-x-1.5">
          {facts.from && <span className="text-xs text-slate-600">From</span>}
          <span className="rate text-[26px] text-navy-950">₹{rupees(facts.price)}</span>
          <span className="text-xs text-slate-600">/ {facts.unit}</span>
          {facts.mrp > 0 && (
            <span className="flex h-4 min-w-0 flex-1 flex-wrap overflow-hidden text-xs leading-4">
              <span aria-hidden="true" className="w-px">&#8203;</span>
              <s aria-label={`MRP ₹${rupees(facts.mrp)}`} className="text-slate-500 tabular-nums">₹{rupees(facts.mrp)}</s>
            </span>
          )}
        </p>
        {(facts.off > 0 || facts.min || facts.holds) && (
          <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs leading-4 tabular-nums">
            {facts.off > 0 && <span className="font-semibold text-emerald-700">{facts.off}% off</span>}
            {(facts.min || facts.holds) && <span className="text-slate-600">{facts.min || facts.holds}</span>}
          </p>
        )}
        <h3 className="mt-1.5 text-sm font-medium leading-5 text-navy-950">
          <Link to={`/product/${product.id}`} className="line-clamp-2 outline-none after:absolute after:inset-0 after:z-[1] after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-brand-600">
            {product.name}
          </Link>
        </h3>
        {facts.spec && <p className="mt-0.5 truncate text-xs leading-4 text-slate-500">{facts.spec}</p>}
      </div>

      <div className="relative order-1 aspect-square w-full overflow-hidden rounded-2xl bg-cement-100">
        <img
          src={cldImage(photo, 480)}
          srcSet={cldSrcSet(photo, PHOTO_WIDTHS)}
          sizes="(min-width: 1280px) 208px, (min-width: 1024px) 24vw, (min-width: 640px) 31vw, 46vw"
          alt=""
          loading="lazy"
          decoding="async"
          className={`h-full w-full object-contain mix-blend-multiply transition-transform duration-500 ease-out group-hover:scale-[1.04] ${available ? "" : "opacity-50 grayscale"}`}
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.removeAttribute("srcset");
            e.currentTarget.src = cleanProductImage(null, product.categoryName || product.category, product.name);
          }}
        />
        {!available && <span className="absolute inset-x-0 bottom-0 bg-white/90 py-1.5 text-center text-xs font-medium text-slate-700">Not available now</span>}
        {action && <div className="absolute bottom-2 right-2 z-10">{action}</div>}
      </div>
      {isPaint && <TinSheet product={product} open={picking} onClose={() => setPicking(false)} />}
    </div>
  );
}

function Step({ label, onClick, children }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="flex h-11 w-10 cursor-pointer items-center justify-center rounded-xl transition-colors hover:bg-white/15 active:bg-white/25">
      {children}
    </button>
  );
}
