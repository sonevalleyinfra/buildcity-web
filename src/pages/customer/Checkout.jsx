import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import Navbar from "../../components/Navbar";
import useAddressForm from "../../components/address/useAddressForm";
import DetailsForm from "../../components/auth/DetailsForm";
import Bill from "../../components/cart/Bill";
import CouponBox from "../../components/cart/CouponBox";
import ShopLoad from "../../components/cart/ShopLoad";
import DeliverTo from "../../components/checkout/DeliverTo";
import OrderedItem from "../../components/checkout/OrderedItem";
import OrderPlaced from "../../components/checkout/OrderPlaced";
import LooseMinimumNote from "../../components/tmt/LooseMinimumNote";
import TmtMinimumNote from "../../components/tmt/TmtMinimumNote";
import MobileHeader from "../../components/ui/MobileHeader";
import SlideSheet from "../../components/ui/SlideSheet";
import { API_BASE_URL } from "../../config/api";
import { authFetch, getToken } from "../../config/authFetch";
import { useAddresses } from "../../context/AddressContext";
import { useStorefront } from "../../context/AdminContext";
import { useAlert } from "../../context/AlertContext";
import { useAuth } from "../../context/AuthContext";
import { useCart } from "../../context/CartContext";
import { useNotifications } from "../../context/NotificationContext";
import { useOrders } from "../../context/OrderContext";
import { useRegion } from "../../context/RegionContext";
import { checkAddress } from "../../utils/addressCheck";
import { lineProblem } from "../../utils/cartProblems";
import { checkoutAddresses, PROFILE_ADDRESS_ID } from "../../utils/checkoutAddresses";
import { findCoupon, isLiveCoupon } from "../../utils/couponCheck";
import { realName } from "../../utils/customerName";
import { formatOrderNumber } from "../../utils/formatId";
import { findMart, tmtShortfalls } from "../../utils/martMinimum";
import { districtFee, orderTotals } from "../../utils/orderTotals";
import { isPaintItem } from "../../utils/paintCart";
import { rupees } from "../../utils/priceDisplay";
import { loadsText, shopLoads } from "../../utils/shopLoads";
import { cartDelivery, isTmtItem, priceCartItems, withLivePrice } from "../../utils/tmtCart";
import usePageTitle from "../../utils/usePageTitle";

const CHECKOUT_KEY_STORAGE = "buildcity_checkout_order_key";
// After this long the same cart is a new order, not a retry
const ORDER_KEY_MINUTES = 30;
const PLACE_ORDER = "Place Order (Cash on Delivery)";

export default function Checkout() {
  const { items, cartReady, tmtVendors: cartTmtVendors, looseShort: cartLooseShort, addTmt, syncPrices, subtotal, mrpTotal = subtotal, clearCart, appliedCoupon, applyCoupon, syncCoupon, removeCoupon } = useCart();
  const { placeOrder } = useOrders();
  const { showAlert } = useAlert();
  const { addNotification } = useNotifications();
  const navigate = useNavigate();
  const location = useLocation();
  const directItem = location.state?.directItem;

  const { user, updateProfile } = useAuth();
  const { products = [], vendors = [], coupons = [], marts, walletSettings: adminWalletSettings, fetchWalletSettings, fetchCloudData } = useStorefront() || {};
  const { region } = useRegion();
  const district = region?.name || "Varanasi";
  const { addresses: contextAddresses = [], isAddressLoading, isSavingAddress, addAddress, updateAddress } = useAddresses();

  // Prices change: always show the shop's current ones
  useEffect(() => {
    syncPrices(products);
  }, [products, items, syncPrices]);

  // Agar user "Buy Now" se aaya hai toh sirf directItem lo, warna regular cart items lo
  const { items: checkoutItems, tmtVendors, looseShort } = useMemo(() => {
    if (directItem) {
      const qty = directItem.qty || directItem.quantity || 1;
      const item = { ...directItem, qty, quantity: qty };
      return priceCartItems([withLivePrice(item, products)]);
    }
    return { items, tmtVendors: cartTmtVendors, looseShort: cartLooseShort };
  }, [directItem, items, cartTmtVendors, cartLooseShort, products]);

  const costOfDirect = (rate) => Math.round(Number(rate || 0) * Number(checkoutItems[0].qty) * 100) / 100;
  const checkoutSubtotal = directItem ? costOfDirect(checkoutItems[0].price) : subtotal;
  const checkoutMrpTotal = directItem ? costOfDirect(checkoutItems[0].mrp || checkoutItems[0].price) : mrpTotal;

  useEffect(() => {
    fetchWalletSettings?.();
  }, [fetchWalletSettings]);

  const [dbAddresses, setDbAddresses] = useState([]);
  const [selectedAddrId, setSelectedAddrId] = useState("");
  const [placing, setPlacing] = useState(false);
  const placingRef = useRef(false);

  // Ek hi order ke har retry pe same idempotency key bhejo, taaki response kho jaane par dubara dabane se
  // duplicate order na bane. Items ya address badle toh nayi key banti hai.
  // sessionStorage me rakhte hain taaki page reload ke baad ka retry bhi wahi key bheje.
  const orderKeyRef = useRef(null);
  if (orderKeyRef.current === null) {
    try {
      orderKeyRef.current = JSON.parse(sessionStorage.getItem(CHECKOUT_KEY_STORAGE) || "null") || { signature: "", key: "" };
    } catch {
      orderKeyRef.current = { signature: "", key: "" };
    }
  }
  const getOrderKey = (signature) => {
    const { signature: last, key: lastKey, at = 0 } = orderKeyRef.current;
    if (last !== signature || !lastKey || Date.now() - at > ORDER_KEY_MINUTES * 60000) {
      orderKeyRef.current = { signature, at: Date.now(), key: "ord_idem_" + Date.now() + "_" + Math.random().toString(36).substring(2, 9) };
      try { sessionStorage.setItem(CHECKOUT_KEY_STORAGE, JSON.stringify(orderKeyRef.current)); } catch {}
    }
    return orderKeyRef.current.key;
  };
  const clearOrderKey = () => {
    orderKeyRef.current = { signature: "", key: "" };
    try { sessionStorage.removeItem(CHECKOUT_KEY_STORAGE); } catch {}
  };

  // Wallet redemption state (with instant local cache)
  const [walletData, setWalletData] = useState(() => {
    try {
      const cached = localStorage.getItem(`buildcity_wallet_${user?.id || "guest"}`);
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [useWallet, setUseWallet] = useState(false);

  useEffect(() => {
    syncCoupon(coupons);
  }, [coupons, syncCoupon]);

  const loadWallet = useCallback(() => {
    if (user) {
      authFetch(`${API_BASE_URL}/api/v1/wallet`)
        .then((r) => r.json())
        .then((data) => {
          if (data && data.success) {
            setWalletData(data);
            try {
              localStorage.setItem(`buildcity_wallet_${user.id || "guest"}`, JSON.stringify(data));
            } catch {}
          }
        })
        .catch(() => {});
    }
  }, [user]);
  useEffect(() => loadWallet(), [loadWallet]);

  // What is typed here is used even when it wasn't saved first
  const addressForm = useAddressForm({ fullName: realName(user?.name), phone: user?.phone });
  const [addressSheet, setAddressSheet] = useState(null); // "new", or the saved address being corrected
  const [addressError, setAddressError] = useState("");

  const [successOrder, setSuccessOrder] = useState(null);
  const [askDetails, setAskDetails] = useState(false); // the name is asked for before the order, if it is still missing
  usePageTitle(successOrder ? "Order placed" : "Checkout");

  // Agar customer ka naam missing ya default hai toh auto update karo
  const maybeUpdateProfileName = (enteredName) => {
    const name = realName(enteredName);
    if (name && !realName(user?.name)) updateProfile({ name }).catch(() => null);
  };

  // Check kar rahe hain ki address active district me deliver ho sakta hai ya nahi
  const isDeliverableInRegion = (addr, currentRegionName) => {
    if (!addr) return false;
    const reg = (currentRegionName || "Varanasi").toLowerCase().trim();
    const city = (addr.city || "").toLowerCase().trim();
    const district = (addr.districtName || addr.regionName || "").toLowerCase().trim();

    if (city === reg || district === reg) return true;
    if (city && reg && (city.includes(reg) || reg.includes(city))) return true;

    return false;
  };

  // Logged in user ke saved addresses load karne ka hook
  useEffect(() => {
    const activeRegion = region?.name || "Varanasi";
    const uniqueAddrs = checkoutAddresses(contextAddresses, user, activeRegion);

    setDbAddresses(uniqueAddrs);
    
    // Pehla deliverable address automatically select kar lo
    const currentSelected = uniqueAddrs.find((a) => a.id === selectedAddrId);
    if (!currentSelected || !isDeliverableInRegion(currentSelected, activeRegion)) {
      const firstDeliverable = uniqueAddrs.find((a) => isDeliverableInRegion(a, activeRegion));
      setSelectedAddrId(firstDeliverable ? firstDeliverable.id : "");
    }
  }, [user, contextAddresses, region?.name]);

  const baseDeliveryFee = districtFee(region);
  const activeWalletSettings = walletData?.settings || adminWalletSettings || {};
  // TMT has its own weight-based charge and stays out of the free-delivery offer
  const delivery = cartDelivery({
    items: checkoutItems, tmtVendors, baseFee: baseDeliveryFee,
    freeEnabled: activeWalletSettings.freeDeliveryEnabled !== false, threshold: Number(activeWalletSettings.freeDeliveryMinAmount ?? 2000),
  });
  const tmtMart = findMart(marts, "tmt");
  const shortfalls = tmtShortfalls(tmtVendors, tmtMart);
  const belowMinimum = shortfalls.length > 0 || looseShort.length > 0;
  const directTmt = directItem && isTmtItem(directItem) ? products.find((p) => p.id === directItem.productId && p.tmt) : null;
  const moveToCart = () => {
    addTmt(directTmt, directItem.sizeMm, Number(directItem.qty));
    navigate("/cart", { replace: true }); // Back must not return here and add it twice
  };

  const couponDiscount = useMemo(() => {
    if (!appliedCoupon) return 0;
    const minOrderVal = Number(appliedCoupon.minOrder) || 0;
    if (checkoutSubtotal < minOrderVal) return 0;
    return orderTotals(delivery.shops, { coupon: appliedCoupon.discountAmount }).discount;
  }, [appliedCoupon, checkoutSubtotal, delivery.shops]);

  // Wallet redemption calculation based on Super Admin safety limits
  const walletBalance = Number(walletData?.balance || 0);
  const walletSettings = activeWalletSettings;
  const walletRedeemEnabled = walletSettings.walletRedeemEnabled !== false;

  const maxWalletApplicable = useMemo(() => {
    if (!walletRedeemEnabled || walletBalance <= 0) return 0;
    const maxPercent = Number(walletSettings.maxWalletUsagePercent ?? 10);
    const maxFlat = Number(walletSettings.maxWalletUsageFlat ?? 500);
    const limit = Math.min(Math.floor(walletBalance), Math.floor((checkoutSubtotal * maxPercent) / 100), maxFlat);
    return orderTotals(delivery.shops, { coupon: couponDiscount, wallet: limit }).wallet;
  }, [walletRedeemEnabled, walletBalance, walletSettings, checkoutSubtotal, delivery.shops, couponDiscount]);

  // After a refresh the saved cart takes a moment to load: only a cart that is really empty goes back
  if (checkoutItems.length === 0 && !successOrder && !cartReady) return null;
  if (checkoutItems.length === 0 && !successOrder) {
    return <Navigate to="/cart" replace />;
  }
  if (successOrder) return <OrderPlaced orders={successOrder.orders?.length > 1 ? successOrder.orders : [successOrder]} isDuplicate={successOrder.isDuplicate} />;

  const appliedWalletDiscount = useWallet ? maxWalletApplicable : 0;
  const totals = orderTotals(delivery.shops, { coupon: couponDiscount, wallet: appliedWalletDiscount });
  const { total } = totals;
  const loads = shopLoads({ items: checkoutItems, tmtVendors, delivery, orders: totals.orders });
  const activeAddress = dbAddresses.find((a) => a.id === selectedAddrId && isDeliverableInRegion(a, region?.name));

  const applyCode = (code) => {
    const { coupon, problem } = findCoupon(code, coupons, checkoutSubtotal);
    if (problem) return problem;
    applyCoupon(coupon);
    return "";
  };

  // A new address half typed and closed is still there when the sheet opens again
  const startNewAddress = () => {
    setAddressError("");
    setAddressSheet("new");
  };
  const startEditAddress = (address, showProblems = false) => {
    addressForm.reset({ ...address, fullName: realName(address.fullName), line: address.street }, showProblems);
    setAddressError("");
    setAddressSheet(address);
  };
  const closeAddressSheet = () => {
    if (addressSheet !== "new") addressForm.reset({ fullName: realName(user?.name), phone: user?.phone });
    setAddressSheet(null);
  };

  const saveAddress = async ({ fullName, phone, line, pincode }) => {
    setAddressError("");
    maybeUpdateProfileName(fullName);
    const editing = addressSheet && addressSheet !== "new" && addressSheet.id !== PROFILE_ADDRESS_ID ? addressSheet : null;
    try {
      const saved = editing
        ? await updateAddress(editing.id, { fullName, phone, line, pincode })
        : await addAddress({ fullName, phone, line, pincode, city: district, state: "Uttar Pradesh", isDefault: true });
      setSelectedAddrId(saved.id);
      setAddressSheet(null);
      addressForm.reset({ fullName: realName(user?.name) || fullName, phone: user?.phone });
    } catch (err) {
      setAddressError(err.message);
    }
  };

  // Order place karne ka main function - vendor aur address map karke
  // givenName: just saved in the details sheet, `user` here is still the one from before
  const submitOrder = async (givenName = "") => {
    if (!user || !getToken()) {
      showAlert({
        title: "Please log in again",
        message: "Your login has ended. Verify your mobile number once more to place the order. Your cart is saved.",
        type: "warning",
        buttonText: "Log in",
      });
      navigate("/login?redirect=/checkout", { state: location.state });
      return;
    }

    const activeRegionName = district;
    const activeRegionId = region?.id || "2ab0f187-d170-4432-8eef-e0ac31ed21c3";

    let targetAddr = activeAddress ? { ...activeAddress, city: activeAddress.city || activeRegionName } : null;
    if (!targetAddr) {
      if (dbAddresses.length > 0) {
        startNewAddress();
        return;
      }
      const typed = addressForm.check();
      if (!typed) return;
      targetAddr = { fullName: typed.fullName, phone: typed.phone, street: typed.line, city: activeRegionName, state: "Uttar Pradesh", pincode: typed.pincode };
    }

    // Saved long ago, without something a driver needs now
    if (checkAddress({ phone: targetAddr.phone || "", street: targetAddr.street, pincode: targetAddr.pincode || "" })) {
      startEditAddress(targetAddr, true);
      return;
    }

    const orderName = realName(targetAddr.fullName) || realName(givenName) || realName(user?.name);
    if (!orderName) {
      setAskDetails(true);
      return;
    }
    targetAddr.fullName = orderName;
    if (!givenName) maybeUpdateProfileName(orderName);

    const stuck = checkoutItems.find((item) => lineProblem(item, products, vendors));
    if (stuck) {
      showAlert({
        title: "This can't be ordered as it is",
        message: directItem ? `${stuck.name} is not on sale the way you chose it. Please choose it again.` : "Something in your cart is not on sale any more. The cart shows which: remove it, then order the rest.",
        type: "warning",
        buttonText: directItem ? "OK" : "Open cart",
      });
      if (!directItem) navigate("/cart");
      return;
    }

    // Tez double-tap: button disable hone (re-render) se pehle doosra tap yahin ruk jaye
    if (placingRef.current) return;
    placingRef.current = true;
    setPlacing(true);

    const orderItems = checkoutItems.map((i) => {
      // The id of a TMT or paint line carries its size; the listing's real id is productId
      const pId = isTmtItem(i) || isPaintItem(i) ? i.productId : i.id || i.productId;
      const cleanName = (i.name || i.productName || "").trim().toLowerCase();

      // Agar vendorId missing hai toh product catalog me dhundo
      const catalogProd = Array.isArray(products)
        ? products.find(
            (p) =>
              p.id === pId ||
              (cleanName && p.name && p.name.trim().toLowerCase() === cleanName)
          )
        : null;

      const resolvedVendorId =
        i.vendorId ||
        catalogProd?.vendorId ||
        catalogProd?.vendor?.id ||
        catalogProd?.vendor?.userId ||
        "";

      const resolvedVendorName =
        i.vendorName ||
        catalogProd?.vendorName ||
        catalogProd?.vendor?.shopName ||
        catalogProd?.vendorInfo?.shopName ||
        "District Vendor";

      return {
        id: pId,
        productId: pId,
        name: i.name || i.productName || "Material Item",
        quantity: i.qty || i.quantity || 1,
        price: i.price || 100,
        ...(isTmtItem(i) ? { sizeMm: i.sizeMm } : {}),
        ...(isPaintItem(i) ? { sizeMl: i.sizeMl } : {}),
        img: i.img || i.imageUrl,
        vendorId: resolvedVendorId,
        vendorName: resolvedVendorName,
      };
    });

    // Natural loading delay taaki customer ko smooth confirmation lage
    const minDelayPromise = new Promise((resolve) => setTimeout(resolve, 1500));

    // Only what is bought and where it goes: a first try that did reach the server also changes the wallet, coupon,
    // rates and address id shown here, and the second try must still count as the same order
    const idempotencyKey = getOrderKey(JSON.stringify({
      items: orderItems.map((i) => [i.id, i.sizeMm || i.sizeMl || "", Number(i.quantity)].join("|")).sort(),
      street: (targetAddr.street || targetAddr.line || "").trim().toLowerCase(),
      region: activeRegionId,
    }));

    try {
      const [realOrder] = await Promise.all([
        placeOrder({
          idempotencyKey,
          customerId: user?.id,
          items: orderItems,
          address: targetAddr,
          total,
          deliveryFee: delivery.charge,
          ...(tmtVendors.length > 0 ? { tmtDelivery: delivery.tmtCharge } : {}),
          districtName: activeRegionName,
          regionId: activeRegionId,
          couponCode: appliedCoupon && couponDiscount > 0 ? appliedCoupon.code : null,
          discountAmount: couponDiscount || 0,
          useWallet: useWallet && appliedWalletDiscount > 0,
          walletDiscount: appliedWalletDiscount || 0,
        }),
        minDelayPromise,
      ]);

      if (!realOrder || (!realOrder.id && (!Array.isArray(realOrder.orders) || realOrder.orders.length === 0))) {
        throw new Error("The order was not placed. Please try again.");
      }

      // Order ban gaya: agla order nayi key se jayega
      clearOrderKey();

      // Real database order confirm hone par hi cart clear karo (sirf agar regular cart se checkout kiya ho)
      if (!directItem) {
        clearCart();
      }
      setSuccessOrder(realOrder);
      // Drop the Buy Now item from the page's history, so a refresh can't order it a second time
      if (directItem) navigate("/checkout", { replace: true, state: null });

      const customerName = targetAddr?.fullName || user?.name || "Customer";
      const displayId = formatOrderNumber(realOrder);
      const orderConfirmedTotal = Number(realOrder.totalAmount || realOrder.total || total);
      addNotification({
        id: `order_confirmed_${Date.now()}`,
        title: `Order ${displayId} placed`,
        message: realOrder.isDuplicate
          ? `This order was already placed, so we did not place it again. Total ₹${orderConfirmedTotal.toLocaleString("en-IN")}.`
          : `Thank you ${customerName}! Your order of ₹${orderConfirmedTotal.toLocaleString("en-IN")} is placed. The shop will confirm it soon.`,
        type: "order",
        link: `/orders`,
        quiet: true, // the page says it
      });
    } catch (err) {
      console.error("Order placement error:", err);
      // Cart clear NAHI hoga taaki customer ke items cart me safe rahein
      const rawMsg = err?.message || "";
      const lowerMsg = rawMsg.toLowerCase();

      if (lowerMsg.includes("authentication required") || lowerMsg.includes("session expired")) {
        showAlert({
          title: "Please log in again",
          message: "Your login has ended. Verify your mobile number once more to place the order. Your cart is saved.",
          type: "warning",
          buttonText: "Log in",
        });
        navigate("/login?redirect=/checkout", { state: location.state });
        return;
      }

      if (err?.code === "DETAILS_REQUIRED") {
        setAskDetails(true);
        return;
      }

      const isNetworkIssue = lowerMsg.includes("failed to fetch") || lowerMsg.includes("network") || lowerMsg.includes("unable to connect");
      // Refused: a price, stock, coupon, wallet or delivery fee may have moved. Load them all, so the next try shows the right total
      if (!isNetworkIssue) {
        fetchCloudData?.();
        loadWallet();
        window.dispatchEvent(new Event("buildcity_regions_updated"));
      }
      const totalChanged = /ha(s|ve) changed/.test(lowerMsg);
      const displayMsg = isNetworkIssue
        ? "The internet connection dropped, so we can't tell yet if your order went through. Please tap Place Order again: it will not be placed twice."
        : rawMsg && rawMsg !== "Order placement failed on server"
        ? rawMsg
        : "The order was not placed. Please try again.";

      showAlert({
        title: isNetworkIssue ? "Connection problem" : totalChanged ? "Please check the new total" : "Order not placed",
        message: displayMsg,
        type: totalChanged ? "warning" : "error",
        buttonText: "OK",
      });
    } finally {
      placingRef.current = false;
      setPlacing(false);
    }
  };

  const noAddressYet = isAddressLoading && dbAddresses.length === 0;
  const placeButton = (className, label = PLACE_ORDER) => (
    <button
      type="button" onClick={() => submitOrder()} disabled={placing || belowMinimum || noAddressYet} aria-label={placing ? undefined : PLACE_ORDER}
      className={`h-12 cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-brand-600 text-[15px] font-semibold text-white transition-colors hover:bg-brand-700 active:scale-[0.98] disabled:cursor-not-allowed ${placing ? "" : "disabled:bg-cement-200 disabled:text-slate-600"} ${className}`}
    >
      {placing && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
      {placing ? "Placing order…" : label}
    </button>
  );

  return (
    <div data-storefront className="min-h-screen w-full max-w-full overflow-x-clip bg-white pb-32 md:pb-16">
      <SlideSheet open={askDetails} onClose={() => setAskDetails(false)} backdropCloses={false} labelledBy="order-details-title">
        <div className="mb-5 pr-12">
          <h2 id="order-details-title" className="display text-[26px] text-navy-950">One last detail</h2>
          <p className="mt-2 text-[15px] leading-snug text-slate-600">The shop needs your name to deliver this order.</p>
        </div>
        <DetailsForm
          submitLabel="Save and place order"
          onSaved={(name) => {
            setAskDetails(false);
            submitOrder(name);
          }}
        />
      </SlideSheet>
      <div className="hidden lg:block"><Navbar /></div>
      <MobileHeader title="Checkout" fallback="/cart" showCart={false} />

      <main className="bc-fade-in mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6 lg:pt-8">
        <h1 className="display mb-8 hidden text-[40px] text-navy-950 lg:block">Checkout</h1>

        <div className="grid items-start gap-9 md:grid-cols-[minmax(0,1fr)_20rem] md:gap-8 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-14">
          <div className="min-w-0 space-y-10">
            <DeliverTo
              addresses={dbAddresses} selectedId={activeAddress?.id} canDeliver={(a) => isDeliverableInRegion(a, region?.name)} district={district}
              loading={isAddressLoading} form={addressForm} sheet={addressSheet} saving={isSavingAddress} error={addressError}
              onSelect={setSelectedAddrId} onSave={saveAddress} onAdd={startNewAddress} onEdit={startEditAddress} onCloseSheet={closeAddressSheet}
            />

            <section aria-labelledby="pay-how">
              <h2 id="pay-how" className="display text-[23px] text-navy-950">Payment</h2>
              <label className="mt-4 flex items-start gap-3 rounded-xl bg-cement-50 p-4 ring-2 ring-inset ring-navy-950">
                <input type="radio" name="payment" checked readOnly className="mt-0.5 h-5 w-5 shrink-0 accent-navy-950" />
                <span className="text-sm leading-snug text-slate-700">
                  <span className="block text-[15px] font-semibold text-navy-950">Cash on Delivery</span>
                  <span className="mt-1 block">Check the material at your site, then pay the driver in cash.</span>
                </span>
              </label>
            </section>

            <section aria-labelledby="your-order">
              <h2 id="your-order" className="display text-[23px] text-navy-950">Your order</h2>
              {loads.length > 1 && <p className="mt-2 text-pretty text-sm leading-snug text-slate-600">{loadsText(loads.length)}</p>}
              <div className="mt-4 space-y-7">
                {loads.map((load) => (
                  <ShopLoad key={load.vendorId} load={load} showCash={loads.length > 1} as="h3">
                    <ul className="divide-y divide-cement-200">
                      {load.items.map((item) => <OrderedItem key={item.id} item={item} />)}
                    </ul>
                  </ShopLoad>
                ))}
              </div>
            </section>
          </div>

          <div className="flex min-w-0 flex-col gap-6 rounded-2xl bg-cement-50 p-5 md:sticky md:top-20 lg:p-6">
            <CouponBox
              offers={coupons.filter((c) => isLiveCoupon(c))} applied={couponDiscount > 0 ? appliedCoupon : null} discount={couponDiscount} goods={checkoutSubtotal}
              onApply={applyCode} onRemove={removeCoupon}
            />
            {maxWalletApplicable > 0 && (
              <label className="flex cursor-pointer select-none items-start gap-3 text-sm leading-snug text-slate-600 tabular-nums">
                <input type="checkbox" checked={useWallet} onChange={(e) => setUseWallet(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-navy-950" />
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold text-navy-950">Use ₹{rupees(maxWalletApplicable)} from your wallet</span>
                  <span className="mt-0.5 block text-[13px]">
                    You have ₹{rupees(walletBalance)}. Up to {Number(walletSettings.maxWalletUsagePercent ?? 10)}% of an order, at most ₹{rupees(walletSettings.maxWalletUsageFlat ?? 500)}, can be paid with it.
                  </span>
                </span>
              </label>
            )}
            <TmtMinimumNote shortfalls={shortfalls} minQty={tmtMart?.minQty} onMoveToCart={directTmt ? moveToCart : undefined} />
            <LooseMinimumNote shortfalls={looseShort} />
            <Bill
              mrpTotal={checkoutMrpTotal} goods={checkoutSubtotal} coupon={couponDiscount > 0 ? { code: appliedCoupon.code, amount: couponDiscount } : null}
              wallet={totals.wallet} delivery={delivery} fee={baseDeliveryFee} total={total}
            />
            {placeButton("hidden w-full md:flex")}
          </div>
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-cement-200 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:hidden">
        <div className="mx-auto flex max-w-lg items-center gap-4">
          <div className="min-w-0 flex-1 tabular-nums">
            <p className="rate text-[25px] text-navy-950">₹{rupees(total)}</p>
            <p className={`mt-0.5 text-[13px] leading-tight ${belowMinimum ? "font-medium text-rose-700" : "text-slate-600"}`}>{belowMinimum ? "Below the minimum" : "cash on delivery"}</p>
          </div>
          {placeButton("inline-flex min-w-40 shrink-0 px-5", "Place order")}
        </div>
      </div>
    </div>
  );
}
