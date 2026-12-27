import { useState, useEffect, useRef } from "react";
import { useParams, Link, Navigate } from "react-router-dom";
import Navbar from "../../components/Navbar";
import MobileHeader from "../../components/ui/MobileHeader";
import { CheckIcon, ChevronLeftIcon, ClockIcon, CloseIcon, PhoneIcon, PinIcon, StoreIcon, WhatsAppIcon } from "../../components/ui/Icons";
import { useAlert } from "../../context/AlertContext";
import { useOrders } from "../../context/OrderContext";
import { SUPPORT_PHONES, whatsAppLink } from "../../config/support";
import { canCustomerCancel, returnedItemText } from "../../utils/orderActions";
import { formatShortId, formatDateTimeIST } from "../../utils/formatId";
import { orderQtyText } from "../../utils/tmtCart";
import { cleanProductImage } from "../../utils/productImage";
import { rupees } from "../../utils/priceDisplay";

const STATUS_MAP = {
  PENDING: { label: "Pending", color: "bg-amber-50 text-amber-800 ring-amber-600/20", accent: "bg-amber-500", text: "text-amber-700" },
  PROCESSING: { label: "Processing", color: "bg-sky-50 text-sky-800 ring-sky-600/20", accent: "bg-sky-600", text: "text-sky-700" },
  CONFIRMED: { label: "Confirmed", color: "bg-sky-50 text-sky-800 ring-sky-600/20", accent: "bg-sky-600", text: "text-sky-700" },
  SHIPPED: { label: "Shipped", color: "bg-indigo-50 text-indigo-800 ring-indigo-600/20", accent: "bg-indigo-600", text: "text-indigo-700" },
  OUT_FOR_DELIVERY: { label: "Out for Delivery", color: "bg-indigo-50 text-indigo-800 ring-indigo-600/20", accent: "bg-indigo-600", text: "text-indigo-700" },
  DELIVERED: { label: "Delivered", color: "bg-emerald-50 text-emerald-800 ring-emerald-600/20", accent: "bg-emerald-600", text: "text-emerald-700" },
  COMPLETED: { label: "Delivered", color: "bg-emerald-50 text-emerald-800 ring-emerald-600/20", accent: "bg-emerald-600", text: "text-emerald-700" },
  CANCELLED: { label: "Cancelled", color: "bg-slate-100 text-slate-700 ring-slate-500/20", accent: "bg-slate-400", text: "text-slate-600" },
};

const STEP_FLOW = [
  { id: "PENDING", label: "Pending" },
  { id: "PROCESSING", label: "Processing" },
  { id: "OUT_FOR_DELIVERY", label: "Out for Delivery" },
  { id: "DELIVERED", label: "Delivered" },
];

const REFRESH_EVENTS = ["buildcity_order_notification", "buildcity_orders_updated", "focus"];

// The order as the server has it now, loaded again when a notification about an order arrives. Until the first answer
// it is the copy from the loaded list, if there is one. state: loading | ready | missing | failed
function useLiveOrder(id) {
  const { getOrder, fetchOrderById } = useOrders();
  const [live, setLive] = useState({ id, order: null, state: "loading" });
  const loadRef = useRef(null);

  useEffect(() => {
    let current = true;
    let latest = 0;
    const load = async () => {
      const mine = ++latest;
      let next;
      try {
        const order = await fetchOrderById(id);
        next = { id, order, state: order ? "ready" : "missing" };
      } catch {
        next = null;
      }
      if (!current || mine !== latest) return;
      // No connection: what is already on the screen stays
      setLive((prev) => next || (prev.id === id && prev.order ? prev : { id, order: null, state: "failed" }));
    };
    loadRef.current = () => {
      setLive({ id, order: null, state: "loading" });
      load();
    };
    loadRef.current();
    REFRESH_EVENTS.forEach((name) => window.addEventListener(name, load));
    return () => {
      current = false;
      REFRESH_EVENTS.forEach((name) => window.removeEventListener(name, load));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const own = live.id === id ? live : { order: null, state: "loading" };
  return {
    order: own.order || getOrder(id) || null,
    state: own.state,
    retry: () => loadRef.current?.(),
    show: (order) => setLive({ id, order, state: "ready" }),
  };
}

const card = "bg-white rounded-2xl ring-1 ring-slate-200/80 p-4 sm:p-5";
const helpButton =
  "inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-white px-3 text-sm font-semibold text-navy-950 ring-1 ring-slate-200 transition-colors hover:bg-slate-50";

function OrderPageFrame({ title, children }) {
  return (
    <div data-storefront className="min-h-screen bg-surface pb-24 lg:pb-12 font-sans">
      <div className="hidden lg:block">
        <Navbar />
      </div>
      <MobileHeader title={title} fallback="/orders" />
      {children}
    </div>
  );
}

function OrderHelp({ orderId }) {
  const text = `Hello BuildCity Team, I need help with my order ${formatShortId(orderId, "ORD")}`;
  return (
    <section className={card} aria-label="Help with this order">
      <h2 className="text-sm font-semibold text-navy-950">Need help with this order?</h2>
      <p className="mt-0.5 text-sm text-slate-500">
        Tell us the order number <span className="font-mono text-navy-950">{formatShortId(orderId, "ORD")}</span>.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {SUPPORT_PHONES.map((phone) => (
          <a key={phone.href} href={phone.href} aria-label={`Call ${phone.display}`} className={`${helpButton} whitespace-nowrap tabular-nums`}>
            <PhoneIcon className="h-4 w-4 shrink-0 text-sky-600" />
            {phone.display}
          </a>
        ))}
        <a href={whatsAppLink(text)} target="_blank" rel="noopener noreferrer" className={helpButton}>
          <WhatsAppIcon className="h-4 w-4 text-emerald-600" />
          WhatsApp
        </a>
      </div>
    </section>
  );
}

export default function OrderDetail() {
  const { id } = useParams();
  const { cancelOrder } = useOrders();
  const { showConfirm, showAlert } = useAlert();
  const { order, state, retry, show } = useLiveOrder(id);
  const [cancelling, setCancelling] = useState(false);

  const rawStatus = (order?.status || "PENDING").toUpperCase();
  const statusInfo = STATUS_MAP[rawStatus] || STATUS_MAP.PENDING;
  const isDelivered = rawStatus === "DELIVERED" || rawStatus === "COMPLETED";

  let currentStepIndex = STEP_FLOW.findIndex((s) => s.id === rawStatus);
  if (currentStepIndex === -1) {
    if (rawStatus === "CONFIRMED") currentStepIndex = 1;
    else if (rawStatus === "SHIPPED") currentStepIndex = 2;
    else currentStepIndex = 0;
  }
  if (isDelivered) {
    currentStepIndex = STEP_FLOW.length - 1;
  }

  // Page load hone par progress bar animation smooth chalane ke liye
  const [progressPercent, setProgressPercent] = useState(0);

  useEffect(() => {
    setProgressPercent(0);
    const target = isDelivered ? 100 : Math.min(100, (currentStepIndex / (STEP_FLOW.length - 1)) * 100);
    const timer = setTimeout(() => {
      setProgressPercent(target);
    }, 120);
    return () => clearTimeout(timer);
  }, [order?.id, currentStepIndex, isDelivered]);

  if (!order && state === "missing") return <Navigate to="/orders" replace />;
  if (!order) {
    return (
      <OrderPageFrame title="Order">
        <main className="max-w-2xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-3 sm:space-y-4">
          {state === "failed" ? (
            <section className={`${card} text-center`} role="alert">
              <h1 className="text-base font-semibold text-navy-950">We couldn't load this order</h1>
              <p className="mt-1 text-sm text-slate-500">Please check your internet connection.</p>
              <button type="button" onClick={retry} className="mt-4 h-11 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-700 cursor-pointer">
                Try again
              </button>
            </section>
          ) : (
            <div aria-busy="true" role="status" aria-label="Loading order" className="space-y-3 sm:space-y-4">
              {["h-32", "h-36", "h-56"].map((height) => (
                <div key={height} className={card}>
                  <div className="bc-skeleton h-4 w-2/5 rounded" />
                  <div className={`bc-skeleton mt-4 rounded-xl ${height}`} />
                </div>
              ))}
            </div>
          )}
        </main>
      </OrderPageFrame>
    );
  }

  const orderDateStr = order.date || order.createdAt || new Date().toISOString();
  const matSubtotal = (order.items || []).reduce((sum, it) => sum + (Number(it.totalPrice) || (Number(it.quantity || 1) * Number(it.priceAtPurchase || 100))), 0);
  const delCharge = Number(order.deliveryFee !== undefined ? order.deliveryFee : 49);
  const discAmount = Number(order.discountAmount || 0);
  const displayTotal = Number(order.totalAmount || order.total) || Math.max(0, matSubtotal + delCharge - discAmount);

  const isCancelled = rawStatus === "CANCELLED";
  const items = order.items || [];
  const shops = [...new Set(items.map((it) => it.vendorName || it.vendor?.shopName).filter(Boolean))];
  const returns = order.returns || [];
  const walletReturned = Number(order.walletReturned || 0);
  const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

  const cancel = async () => {
    setCancelling(true);
    try {
      show(await cancelOrder(order.id));
    } catch (err) {
      showAlert({ title: "Order not cancelled", message: err.message || "Please try again.", type: "warning", buttonText: "OK" });
    } finally {
      setCancelling(false);
    }
  };
  const askCancel = () =>
    showConfirm({
      title: "Cancel this order?",
      message: `The shop will be told not to deliver it.${Number(order.walletDiscount) > 0 ? ` ${inr(order.walletDiscount)} goes back to your wallet.` : ""} This can't be undone.`,
      type: "warning",
      confirmText: "Cancel order",
      cancelText: "Keep order",
      onConfirm: cancel,
    });

  return (
    <OrderPageFrame title={`Order ${formatShortId(order.id, "ORD")}`}>
      <main className="bc-fade-in max-w-2xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-3 sm:space-y-4">
        <Link to="/orders" className="hidden lg:inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-navy-950">
          <ChevronLeftIcon className="h-4 w-4" />
          All orders
        </Link>

        {/* Summary */}
        <section className={card}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-lg font-semibold text-navy-950">
              Order <span className="font-mono">{formatShortId(order.id, "ORD")}</span>
            </h1>
            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${statusInfo.color}`}>
              {statusInfo.label}
            </span>
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
            <ClockIcon className="h-4 w-4 shrink-0" />
            {formatDateTimeIST(orderDateStr)}
          </p>
          <div className="mt-3 flex items-start gap-2.5 border-t border-slate-100 pt-3">
            <PinIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <div className="min-w-0 text-sm">
              <p className="text-xs text-slate-500">Delivering to</p>
              <p className="font-medium text-navy-950 break-words">
                {order.address?.line || order.address?.street || "Site Address"}, {order.address?.city || "Uttar Pradesh"}
              </p>
            </div>
          </div>
        </section>

        {/* Tracking */}
        <section className={card} aria-label="Order progress">
          {isCancelled ? (
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                <CloseIcon className="h-4 w-4" strokeWidth={2.2} />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-navy-950">This order was cancelled</h2>
                <p className="mt-0.5 text-sm text-slate-500">Nothing will be delivered or collected for it.</p>
                {walletReturned > 0 && <p className="mt-1 text-sm font-medium text-emerald-700 tabular-nums">{inr(walletReturned)} is back in your wallet.</p>}
              </div>
            </div>
          ) : (
            <>
              <h2 className="mb-5 text-sm font-semibold text-navy-950">Tracking</h2>
              <div className="relative">
                <div className="absolute top-4 h-0.5 -translate-y-1/2 rounded-full bg-slate-100" style={{ left: "12.5%", right: "12.5%" }}>
                  <div
                    className={`h-full rounded-full ${isDelivered ? "bg-emerald-600" : statusInfo.accent}`}
                    style={{ width: `${progressPercent}%`, transition: "width 900ms cubic-bezier(0.22, 1, 0.36, 1)" }}
                  />
                </div>
                <ol className="relative z-10 flex items-start justify-between">
                  {STEP_FLOW.map((step, i) => {
                    const isPassed = isDelivered || i < currentStepIndex;
                    const isCurrent = !isDelivered && i === currentStepIndex;
                    return (
                      <li key={step.id} className="flex flex-1 flex-col items-center" aria-current={isCurrent ? "step" : undefined}>
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold transition-colors duration-500 ${
                            isPassed
                              ? `${isDelivered ? "bg-emerald-600" : statusInfo.accent} text-white`
                              : isCurrent
                              ? `${statusInfo.accent} text-white ring-4 ring-slate-900/5`
                              : "bg-white text-slate-400 ring-2 ring-inset ring-slate-200"
                          }`}
                        >
                          {isPassed ? <CheckIcon className="h-4 w-4" strokeWidth={2.6} /> : i + 1}
                        </span>
                        <span
                          className={`mt-2 px-1 text-center text-xs leading-tight ${
                            isCurrent ? `font-semibold ${statusInfo.text}` : isPassed ? "font-medium text-navy-950" : "text-slate-400"
                          }`}
                        >
                          {step.label}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </>
          )}
        </section>

        {/* Returned goods */}
        {returns.length > 0 && (
          <section className={card} aria-label="Returned items">
            <h2 className="text-sm font-semibold text-navy-950">Returned items</h2>
            <ul className="mt-2 divide-y divide-slate-100">
              {returns.map((ret) => (
                <li key={ret.id} className="py-2 text-sm first:pt-0 last:pb-0">
                  <p className="break-words font-medium text-navy-950">{(ret.returnItems || []).map(returnedItemText).join(", ")}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{formatDateTimeIST(ret.createdAt)}</p>
                  <p className="mt-0.5 text-slate-600 tabular-nums">Cash refund: {inr(ret.netRefundCash)}</p>
                  {Number(ret.cashbackDeducted) > 0 && (
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{inr(ret.cashbackDeducted)} cashback already in your wallet was taken off the refund.</p>
                  )}
                </li>
              ))}
            </ul>
            {!isCancelled && walletReturned > 0 && <p className="mt-2 text-sm font-medium text-emerald-700 tabular-nums">{inr(walletReturned)} is back in your wallet.</p>}
          </section>
        )}

        {/* Items + bill */}
        <section className={card}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-navy-950">Items</h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {items.length} {items.length === 1 ? "item" : "items"}
            </span>
          </div>

          {shops.length > 0 && (
            <p className="mb-3 flex items-start gap-2 text-sm text-slate-600">
              <StoreIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <span className="min-w-0 break-words">
                Sold by <span className="font-medium text-navy-950">{shops.join(", ")}</span>
              </span>
            </p>
          )}

          <ul className="divide-y divide-slate-100">
            {items.map((item, idx) => {
              const itemName = item.productName || item.name || "Material Item";
              const itemQty = Number(item.quantity || item.qty || 1);
              const itemPrice = Number(item.priceAtPurchase || item.unitPrice || item.price || 100);
              const itemImg = cleanProductImage(item);
              const itemTotal = item.totalPrice ? Number(item.totalPrice) : itemQty * itemPrice;

              return (
                <li key={item.id || idx} className="flex items-center gap-3 py-2.5 first:pt-0">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-white p-1 ring-1 ring-slate-100 flex items-center justify-center">
                    <img
                      src={itemImg}
                      alt=""
                      className="h-full w-full object-contain"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = cleanProductImage(null, item.categoryName || item.category, itemName);
                      }}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-medium text-navy-950">{itemName}</p>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                      {orderQtyText(item, itemQty)} × ₹{rupees(itemPrice)}
                    </p>
                    {shops.length > 1 && <p className="mt-0.5 truncate text-xs text-slate-500">{item.vendorName || item.vendor?.shopName}</p>}
                  </div>
                  <span className="text-sm font-semibold text-navy-950 tabular-nums">₹{itemTotal.toLocaleString("en-IN")}</span>
                </li>
              );
            })}
          </ul>

          <dl className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-sm">
            <div className="flex justify-between text-slate-600">
              <dt>Materials subtotal</dt>
              <dd className="tabular-nums text-navy-950">₹{matSubtotal.toLocaleString("en-IN")}</dd>
            </div>
            <div className="flex justify-between text-slate-600">
              <dt>Delivery fee</dt>
              <dd className="tabular-nums text-navy-950">
                {delCharge === 0 ? <span className="font-medium text-emerald-700">Free</span> : `₹${delCharge.toLocaleString("en-IN")}`}
              </dd>
            </div>
            {discAmount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>Coupon ({order.couponCode || "applied"})</dt>
                <dd className="tabular-nums">− ₹{discAmount.toLocaleString("en-IN")}</dd>
              </div>
            )}
            {Number(order.walletDiscount) > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>Paid from wallet</dt>
                <dd className="tabular-nums">− ₹{Number(order.walletDiscount).toLocaleString("en-IN")}</dd>
              </div>
            )}
            <div className="flex items-center justify-between border-t border-slate-100 pt-3">
              <dt className="flex items-center gap-2 font-semibold text-navy-950">
                Total
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">Cash on delivery</span>
              </dt>
              <dd className="text-lg font-semibold text-navy-950 tabular-nums">₹{displayTotal.toLocaleString("en-IN")}</dd>
            </div>
          </dl>
        </section>

        <OrderHelp orderId={order.id} />

        {canCustomerCancel(rawStatus) && (
          <button
            type="button"
            onClick={askCancel}
            disabled={cancelling}
            className="h-11 w-full rounded-xl bg-white text-sm font-semibold text-rose-700 ring-1 ring-rose-200 transition-colors hover:bg-rose-50 disabled:opacity-60 cursor-pointer"
          >
            {cancelling ? "Cancelling..." : "Cancel order"}
          </button>
        )}
      </main>
    </OrderPageFrame>
  );
}
