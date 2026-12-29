import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "../../components/Navbar";
import Bill from "../../components/cart/Bill";
import CartLine from "../../components/cart/CartLine";
import CouponBox from "../../components/cart/CouponBox";
import FreeDeliveryProgress from "../../components/cart/FreeDeliveryProgress";
import ShopLoad from "../../components/cart/ShopLoad";
import { useOpenLogin } from "../../components/auth/openLogin";
import LooseMinimumNote from "../../components/tmt/LooseMinimumNote";
import TmtMinimumNote from "../../components/tmt/TmtMinimumNote";
import TmtQtyInput from "../../components/tmt/TmtQtyInput";
import EmptyState from "../../components/ui/EmptyState";
import { CartIcon, PinIcon } from "../../components/ui/Icons";
import MobileHeader from "../../components/ui/MobileHeader";
import QtyStepper from "../../components/ui/QtyStepper";
import RowLink from "../../components/ui/RowLink";
import { API_BASE_URL } from "../../config/api";
import { authFetch } from "../../config/authFetch";
import { TMT_SHOP_PATH } from "../../config/marts";
import { useStorefront } from "../../context/AdminContext";
import { useAlert } from "../../context/AlertContext";
import { useAuth } from "../../context/AuthContext";
import { useCart } from "../../context/CartContext";
import { useRegion } from "../../context/RegionContext";
import { WorkIcon } from "../../data/works";
import { lineLimit, lineProblem, listingOf, stockWarning } from "../../utils/cartProblems";
import { findCoupon, isLiveCoupon } from "../../utils/couponCheck";
import { findMart, tmtShortfalls } from "../../utils/martMinimum";
import { districtFee, orderTotals } from "../../utils/orderTotals";
import { colourRates, isPaintItem } from "../../utils/paintCart";
import { realMrp, rupees } from "../../utils/priceDisplay";
import { isPackLine, unitCount, unitWordOf } from "../../utils/productPacks";
import { loadsText, shopLoads } from "../../utils/shopLoads";
import { formatQty, isLoose, unitWord } from "../../utils/steelPricing";
import { cartDelivery, isTmtItem } from "../../utils/tmtCart";
import usePageTitle from "../../utils/usePageTitle";

const productPath = (item) => `/product/${isTmtItem(item) || isPaintItem(item) ? item.productId : item.id.replace(/(-\d+mm)?(-pack-\d+)?$/, "")}`;

/** The small print of a line: what one unit costs, and what more of it would save */
function lineNotes(item, listing) {
  if (isTmtItem(item)) {
    const loose = isLoose(item.tmt);
    const missing = item.nextStep && Number((item.nextStep.minKg - item.listingKg).toFixed(2));
    return [
      { text: `₹${rupees(item.price)} / ${item.unit}${item.tmt.sellBy === "PIECE" ? `, ${rupees(item.kg)} kg` : ""}${loose && item.tmt.minQty > 1 ? `, minimum ${formatQty("CFT", item.tmt.minQty)}` : ""}` },
      item.pct > 0 && { text: `${item.pct}% bulk discount`, good: true },
      item.nextStep && { text: `Add ${rupees(missing)} ${loose ? "CFT more of this" : "kg more of this brand"} for ${item.nextStep.pct}% off` },
    ];
  }
  if (isPackLine(item) && Number(item.packQty) > 1) {
    const unit = listing?.unit;
    return [{ text: `₹${rupees(item.price / item.packQty)} / ${unitWordOf(unit)}${item.qty > 1 ? `, ${unitCount(item.qty * item.packQty, unit)} in all` : ""}` }];
  }
  // Said only where the customer could have chosen a colour
  const isWhite = listing && !item.colorCode && colourRates(listing);
  return [isWhite && { text: "White, as it comes" }, item.qty > 1 && { text: `₹${rupees(item.price)} each` }];
}

export default function Cart() {
  const { user } = useAuth();
  const openLogin = useOpenLogin();
  const {
    items, cartReady, tmtVendors, looseShort, syncPrices, updateQty, removeItem, subtotal, mrpTotal, hasRegionMismatch, cartRegionName, currentRegionName,
    updateCartToCurrentRegion, appliedCoupon, syncCoupon, applyCoupon, removeCoupon,
  } = useCart();
  const { coupons: storeCoupons = [], products = [], vendors = [], marts, walletSettings, fetchWalletSettings } = useStorefront();
  const { region } = useRegion();
  const { showAlert } = useAlert();
  const navigate = useNavigate();
  usePageTitle("Cart");

  useEffect(() => {
    fetchWalletSettings?.();
  }, [fetchWalletSettings]);

  // Prices change: always show the shop's current ones
  useEffect(() => {
    syncPrices(products);
  }, [products, items, syncPrices]);

  const [dbCoupons, setDbCoupons] = useState(storeCoupons);
  const [couponsLoaded, setCouponsLoaded] = useState(false);
  const [isUpdatingPrices, setIsUpdatingPrices] = useState(false);
  // The coupon that was taken off because the cart fell below its minimum
  const [couponLost, setCouponLost] = useState(null);
  const [couponEndedText, setCouponEndedText] = useState("");

  // An empty cart may still be loading: a coupon is only taken off a cart that has something in it
  useEffect(() => {
    if (!appliedCoupon || items.length === 0) return;
    const minOrder = Number(appliedCoupon.minOrder) || 0;
    if (subtotal >= minOrder) return;
    removeCoupon();
    setCouponLost({ code: appliedCoupon.code, minOrder });
  }, [appliedCoupon, items.length, subtotal, removeCoupon]);

  const problems = useMemo(() => new Map(items.map((item) => [item.id, lineProblem(item, products, vendors)])), [items, products, vendors]);
  const blockedCount = [...problems.values()].filter(Boolean).length;
  const blocked = blockedCount > 0;

  const handleUpdateRegionPrices = async () => {
    setIsUpdatingPrices(true);
    try {
      const { removedItems } = await updateCartToCurrentRegion(products);
      if (removedItems && removedItems.length > 0) {
        showAlert({
          title: "Some items were removed",
          message: `The following product(s) are not available in ${currentRegionName} and have been removed from your cart:\n\n• ${removedItems.join("\n• ")}`,
          type: "warning",
          buttonText: "Understood",
        });
      } else {
        showAlert({
          title: "Prices updated",
          message: `Your cart now shows ${currentRegionName} rates.`,
          type: "success",
          buttonText: "OK",
        });
      }
    } catch (err) {
      showAlert({
        title: "Couldn't update prices",
        message: err.message || "Please try again.",
        type: "error",
        buttonText: "OK",
      });
    } finally {
      setIsUpdatingPrices(false);
    }
  };

  const handleProceedToCheckout = async () => {
    if (blocked) {
      showAlert({
        title: "Some items are unavailable",
        message: "Your cart contains items that are currently unavailable. Remove them from your cart to continue to checkout.",
        type: "warning",
        buttonText: "Understood",
      });
      return;
    }

    if (hasRegionMismatch) {
      try {
        await updateCartToCurrentRegion(products);
      } catch (err) {
        console.warn("Auto region sync on checkout:", err.message);
      }
    }
    if (!user) {
      openLogin({ redirect: "/checkout" });
      return;
    }
    navigate("/checkout");
  };

  // Coupons as they are now: on opening, every five minutes, and when the page is looked at again
  useEffect(() => {
    let isMounted = true;

    const fetchLiveCoupons = async () => {
      try {
        const res = await authFetch(`${API_BASE_URL}/api/v1/coupons`);
        if (res.ok) {
          const data = await res.json();
          if (isMounted && Array.isArray(data)) {
            setCouponsLoaded(true);
            setDbCoupons((prev) => (JSON.stringify(prev) === JSON.stringify(data) ? prev : data));
          }
        }
      } catch {}
    };

    fetchLiveCoupons();
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        fetchLiveCoupons();
      }
    }, 300000);

    const onSync = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        fetchLiveCoupons();
      }
    };
    window.addEventListener("focus", onSync);
    window.addEventListener("visibilitychange", onSync);
    window.addEventListener("buildcity_coupons_updated", onSync);

    return () => {
      isMounted = false;
      clearInterval(interval);
      window.removeEventListener("focus", onSync);
      window.removeEventListener("visibilitychange", onSync);
      window.removeEventListener("buildcity_coupons_updated", onSync);
    };
  }, []);

  const coupons = couponsLoaded ? dbCoupons : storeCoupons;
  const offers = coupons.filter((c) => isLiveCoupon(c));

  // A coupon left in the cart from an earlier visit may have ended or been deleted since
  const couponEnded = couponsLoaded && appliedCoupon && !offers.some((c) => c.code === appliedCoupon.code) ? appliedCoupon.code : "";
  useEffect(() => {
    if (!couponEnded) return;
    removeCoupon();
    setCouponLost(null);
    setCouponEndedText(`Coupon ${couponEnded} has ended, so we removed it.`);
  }, [couponEnded, removeCoupon]);
  useEffect(() => {
    if (couponsLoaded) syncCoupon(dbCoupons);
  }, [couponsLoaded, dbCoupons, syncCoupon]);

  const applyCode = (code) => {
    const { coupon, problem } = findCoupon(code, coupons, subtotal);
    if (problem) return problem;
    applyCoupon(coupon);
    setCouponLost(null);
    setCouponEndedText("");
    return "";
  };
  const couponMessage = couponEndedText || (couponLost && subtotal < couponLost.minOrder ? `${couponLost.code} was taken off: it works from ₹${rupees(couponLost.minOrder)} of material.` : "");

  const fee = districtFee(region);
  const freeAbove = Number(walletSettings?.freeDeliveryMinAmount ?? 2000);
  const freeEnabled = walletSettings?.freeDeliveryEnabled !== false;
  // TMT has its own weight-based charge and stays out of the free-delivery offer
  const delivery = cartDelivery({ items, tmtVendors, baseFee: fee, freeEnabled, threshold: freeAbove });
  const totals = orderTotals(delivery.shops, { coupon: appliedCoupon?.discountAmount });
  const loads = shopLoads({ items, tmtVendors, delivery, orders: totals.orders });

  const tmtMart = findMart(marts, "tmt");
  const shortfalls = tmtShortfalls(tmtVendors, tmtMart);
  const tmtToAdd = shortfalls.reduce((sum, s) => sum + s.addKg, 0);
  // Sand and gitti: each product needs its shop's minimum (docs/rules.md 7.3). One tap raises it to that.
  const looseToAdd = looseShort.reduce((sum, s) => sum + s.add, 0);
  const raiseToMinimum = (short) => {
    const line = items.find((i) => i.id === short.lineId);
    if (line) updateQty(line.id, (Number(line.qty) || 0) + short.add);
  };

  if (items.length === 0) {
    return (
      <div data-storefront className="min-h-screen w-full max-w-full overflow-x-clip bg-white pb-24">
        <div className="hidden lg:block"><Navbar /></div>
        <MobileHeader title="Cart" showCart={false} />
        {cartReady && (
          <main className="mx-auto max-w-md px-4 pt-6 sm:pt-12">
            <h1 className="hidden lg:block lg:sr-only">Cart</h1>
            <EmptyState
              icon={CartIcon} title="Your cart is empty" description="Cement, TMT, sand, gitti and paint from shops near you, brought to your site."
              actionLabel="Browse materials" actionTo="/categories"
            />
            <RowLink to="/calculator" title="Not sure how much you need?" icon={<WorkIcon work="slab" className="h-9 w-9" />}>Give the size of your slab, wall or house</RowLink>
          </main>
        )}
      </div>
    );
  }

  // What the big button does next: on its own on computers, in the bar at the bottom on phones
  const next = blocked
    ? { label: "Remove what can't be ordered", short: "Checkout", disabled: true }
    : hasRegionMismatch
    ? { label: "Update prices to continue", short: "Checkout", disabled: true }
    : tmtToAdd > 0
    ? { label: `Add ${rupees(tmtToAdd)} kg more TMT`, short: `Add ${rupees(tmtToAdd)} kg TMT`, run: () => navigate(TMT_SHOP_PATH) }
    : looseToAdd > 0
    ? { label: `Add ${rupees(looseToAdd)} CFT to reach the minimum`, short: `Add ${rupees(looseToAdd)} CFT`, run: () => looseShort.forEach(raiseToMinimum) }
    : { label: "Proceed to Checkout", short: "Checkout", run: handleProceedToCheckout };
  const mainButton = (className, label) => (
    <button
      type="button" disabled={next.disabled} onClick={next.run}
      className={`h-12 cursor-pointer items-center justify-center rounded-xl bg-brand-600 text-[15px] font-semibold text-white transition-colors hover:bg-brand-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-cement-200 disabled:text-slate-600 tabular-nums ${className}`}
    >
      {label}
    </button>
  );
  const itemsText = `${items.length} ${items.length === 1 ? "item" : "items"}`;

  return (
    <div data-storefront className="min-h-screen w-full max-w-full overflow-x-clip bg-white pb-28 md:pb-24 lg:pb-16">
      <div className="hidden lg:block"><Navbar /></div>
      <MobileHeader title="Cart" subtitle={itemsText} showCart={false} />

      <main className="bc-fade-in mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6 lg:pt-8">
        <h1 className="display mb-6 hidden text-[40px] text-navy-950 lg:block">Cart</h1>

        {hasRegionMismatch && (
          <div role="status" className="mb-5 flex flex-col gap-3 rounded-2xl bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-3 text-sm leading-snug text-amber-950">
              <PinIcon className="mt-px h-5 w-5 shrink-0 text-amber-700" />
              <span>
                <span className="block font-semibold">District changed to {currentRegionName}</span>
                These rates are from {cartRegionName}. Change them to {currentRegionName} rates to order.
              </span>
            </p>
            <button
              type="button" disabled={isUpdatingPrices} onClick={handleUpdateRegionPrices}
              className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700 active:scale-[0.98] disabled:opacity-60"
            >
              {isUpdatingPrices && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
              {isUpdatingPrices ? "Updating prices…" : `Update prices for ${currentRegionName}`}
            </button>
          </div>
        )}

        <div className="grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_20rem] lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-14">
          <div className="min-w-0 space-y-7">
            {(shortfalls.length > 0 || looseShort.length > 0) && (
              <div className="space-y-3">
                <TmtMinimumNote shortfalls={shortfalls} minQty={tmtMart?.minQty} />
                <LooseMinimumNote shortfalls={looseShort} onAdd={raiseToMinimum} />
              </div>
            )}
            {loads.length > 1 && <p className="text-pretty text-sm leading-snug text-slate-600">{loadsText(loads.length)}</p>}
            {loads.map((load) => (
              <ShopLoad key={load.vendorId} load={load} showCash={loads.length > 1}>
                <ul className="divide-y divide-cement-200">
                  {load.items.map((item) => {
                    const listing = listingOf(item, products);
                    const limit = lineLimit(item, items, products);
                    const unavailable = problems.get(item.id);
                    return (
                      <CartLine
                        key={item.id} item={item} to={productPath(item)} mrp={realMrp(item.price, Number(item.mrp || listing?.mrp)) || item.price}
                        notes={lineNotes(item, listing)} warning={stockWarning(item, limit)} unavailable={unavailable} onRemove={() => removeItem(item.id)}
                      >
                        {isTmtItem(item) ? (
                          <TmtQtyInput
                            size="sm" value={item.qty} max={limit === undefined ? 50000 : Math.max(limit, 1)} perKg={item.tmt.sellBy !== "PIECE"}
                            unit={item.tmt.sellBy === "KG" ? "kg" : item.tmt.sellBy === "PIECE" ? "bars" : unitWord(item.tmt.sellBy)}
                            label={`${item.name} quantity`} onChange={(q) => updateQty(item.id, q)}
                          />
                        ) : (
                          <QtyStepper size="sm" value={item.qty} max={limit} label={`${item.name} quantity`} onChange={(q) => updateQty(item.id, q)} />
                        )}
                      </CartLine>
                    );
                  })}
                </ul>
              </ShopLoad>
            ))}
          </div>

          <div className="flex min-w-0 flex-col gap-6 rounded-2xl bg-cement-50 p-5 md:sticky md:top-20 lg:p-6">
            <CouponBox
              offers={offers} applied={appliedCoupon} discount={totals.discount} goods={subtotal} message={couponMessage}
              onApply={applyCode} onRemove={removeCoupon}
            />
            <FreeDeliveryProgress delivery={delivery} fee={fee} above={freeAbove} enabled={freeEnabled} />
            <Bill
              mrpTotal={mrpTotal} goods={subtotal} coupon={appliedCoupon && { code: appliedCoupon.code, amount: totals.discount }}
              delivery={delivery} fee={fee} total={totals.total}
            />
            {mainButton("hidden w-full md:flex", next.label)}
            <p className="text-center text-[13px] leading-snug text-slate-600">Pay in cash when it reaches your site</p>
          </div>
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-cement-200 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:hidden">
        <div className="mx-auto flex max-w-lg items-center gap-4">
          <div className="min-w-0 flex-1 tabular-nums" aria-live="polite">
            <p className="rate text-[25px] text-navy-950">₹{rupees(totals.total)}</p>
            <p className={`mt-0.5 text-[13px] leading-tight ${blocked ? "font-medium text-rose-700" : "text-slate-600"}`}>
              {blocked ? `${blockedCount} ${blockedCount === 1 ? "item" : "items"} can't be ordered` : delivery.charge > 0 ? `with ₹${rupees(delivery.charge)} delivery` : "with free delivery"}
            </p>
          </div>
          {mainButton("inline-flex min-w-36 shrink-0 px-5", next.short)}
        </div>
      </div>
    </div>
  );
}
