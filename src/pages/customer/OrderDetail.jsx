import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import Navbar from "../../components/Navbar";
import Bill from "../../components/cart/Bill";
import OrderTracker from "../../components/orders/OrderTracker";
import EmptyState from "../../components/ui/EmptyState";
import { AlertIcon, ChevronLeftIcon, PhoneIcon, WhatsAppIcon } from "../../components/ui/Icons";
import MobileHeader from "../../components/ui/MobileHeader";
import { SUPPORT_PHONES, whatsAppLink } from "../../config/support";
import { useStorefront } from "../../context/AdminContext";
import { useAlert } from "../../context/AlertContext";
import { useOrders } from "../../context/OrderContext";
import { cldImage } from "../../utils/cloudinary";
import { formatDateTimeIST, formatOrderNumber } from "../../utils/formatId";
import { canCustomerCancel, returnedItemText } from "../../utils/orderActions";
import { orderStage } from "../../utils/orderProgress";
import { splitColour } from "../../utils/paintCart";
import { rupees } from "../../utils/priceDisplay";
import { cleanProductImage } from "../../utils/productImage";
import { orderQtyText } from "../../utils/tmtCart";
import usePageTitle from "../../utils/usePageTitle";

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

const helpButton =
  "inline-flex h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-cement-100 px-4 text-sm font-semibold text-navy-950 transition-colors hover:bg-cement-200 tabular-nums";
const heading = "text-[15px] font-semibold text-navy-950";

function OrderPageFrame({ title, children }) {
  return (
    <div data-storefront className="min-h-screen w-full max-w-full overflow-x-clip bg-white pb-28 lg:pb-16">
      <div className="hidden lg:block"><Navbar /></div>
      <MobileHeader title={title} titleAs="p" fallback="/orders" />
      <main className="mx-auto max-w-2xl px-4 pt-6 sm:px-6 lg:pt-8">
        <Link to="/orders" className="mb-5 hidden h-9 items-center gap-1 text-sm font-medium text-slate-600 hover:text-navy-950 lg:inline-flex">
          <ChevronLeftIcon className="h-4 w-4" /> My orders
        </Link>
        {children}
      </main>
    </div>
  );
}

function OrderHelp({ order }) {
  const text = `Hello BuildCity Team, I need help with my order ${formatOrderNumber(order)}`;
  return (
    <section aria-labelledby="order-help">
      <h2 id="order-help" className={heading}>Need help with this order?</h2>
      <p className="mt-1 text-sm text-slate-600">Tell us the number {formatOrderNumber(order)}.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {SUPPORT_PHONES.map((phone) => (
          <a key={phone.href} href={phone.href} aria-label={`Call ${phone.display}`} className={helpButton}>
            <PhoneIcon className="h-4 w-4 shrink-0" /> {phone.display}
          </a>
        ))}
        <a href={whatsAppLink(text)} target="_blank" rel="noopener noreferrer" className={helpButton}>
          <WhatsAppIcon className="h-[18px] w-[18px] text-emerald-600" /> WhatsApp
        </a>
      </div>
    </section>
  );
}

/** One line of the order; it leads to the product as long as that is on sale, to look at it or order it again */
function Line({ item, onSale }) {
  const { name, colour } = splitColour(item.productName || item.name || "Material");
  const qty = Number(item.quantity || item.qty || 1);
  const rate = Number(item.priceAtPurchase || item.unitPrice || item.price || 0);
  return (
    <li className="flex items-center gap-3.5 py-3">
      <img
        src={cldImage(cleanProductImage(item), 160)} alt="" loading="lazy" decoding="async"
        onError={(e) => {
          e.currentTarget.onerror = null;
          e.currentTarget.src = cleanProductImage(null, item.categoryName || item.category, name);
        }}
        className="h-14 w-14 shrink-0 rounded-lg bg-cement-100 object-cover"
      />
      <div className="min-w-0 flex-1 text-[13px] leading-snug text-slate-600 tabular-nums">
        {onSale ? (
          <Link to={`/product/${item.vendorProductId}`} className="break-words text-[15px] font-medium text-navy-950 hover:text-brand-700">{name}</Link>
        ) : (
          <p className="break-words text-[15px] font-medium text-navy-950">{name}</p>
        )}
        {colour && <p className="mt-0.5 break-words">Colour: {colour}</p>}
        <p className="mt-0.5">{orderQtyText(item, qty)} × ₹{rupees(rate)}</p>
      </div>
      <p className="shrink-0 text-[15px] font-semibold text-navy-950 tabular-nums">₹{rupees(Number(item.totalPrice) || qty * rate)}</p>
    </li>
  );
}

export default function OrderDetail() {
  const { id } = useParams();
  const { cancelOrder } = useOrders();
  const { products = [] } = useStorefront();
  const { showConfirm, showAlert } = useAlert();
  const { order, state, retry, show } = useLiveOrder(id);
  const [cancelling, setCancelling] = useState(false);
  usePageTitle(order ? `Order ${formatOrderNumber(order)}` : "Order");

  if (!order && state === "missing") return <Navigate to="/orders" replace />;
  if (!order) {
    return (
      <OrderPageFrame title="Order">
        {state === "failed" ? (
          <div role="alert">
            <EmptyState icon={AlertIcon} title="This order couldn't be loaded" description="Please check your internet connection." actionLabel="Try again" onAction={retry} />
          </div>
        ) : (
          <div role="status" aria-label="Loading order" className="space-y-8">
            <div className="bc-skeleton h-9 w-3/4 rounded" />
            <div className="bc-skeleton h-16 rounded-xl" />
            <div className="bc-skeleton h-56 rounded-xl" />
          </div>
        )}
      </OrderPageFrame>
    );
  }

  const stage = orderStage(order);
  const items = order.items || [];
  // New orders come from one shop; some of the first ones from several
  const shops = [...new Set(items.map((it) => it.vendorName || it.vendor?.shopName).filter(Boolean))];
  const goods = items.reduce((sum, it) => sum + (Number(it.totalPrice) || Number(it.quantity || 1) * Number(it.priceAtPurchase || 0)), 0);
  const deliveryFee = Number(order.deliveryFee || 0);
  const discount = Number(order.discountAmount || 0);
  const wallet = Number(order.walletDiscount || 0);
  const total = Number(order.totalAmount || order.total) || Math.max(0, goods + deliveryFee - discount - wallet);
  const returns = order.returns || [];
  const walletReturned = Number(order.walletReturned || 0);
  const inr = (n) => `₹${rupees(n)}`;
  const address = order.address || {};
  const cashText = { delivered: "Paid in cash on delivery", cancelled: "" }[stage.key] ?? "To pay in cash when it reaches your site";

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
      message: `The shop will be told not to deliver it.${wallet > 0 ? ` ${inr(wallet)} goes back to your wallet.` : ""} This can't be undone.`,
      type: "warning",
      confirmText: "Cancel order",
      cancelText: "Keep order",
      onConfirm: cancel,
    });

  return (
    <OrderPageFrame title={`Order ${formatOrderNumber(order)}`}>
      <div className="bc-fade-in space-y-9">
        <section aria-label="Status">
          <h1 className="display text-[32px] text-navy-950 sm:text-[38px]">{stage.title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 tabular-nums">
            <span className="mr-4 inline-block">Order {formatOrderNumber(order)}</span>
            <span className="inline-block">Placed {formatDateTimeIST(order.date || order.createdAt)}</span>
          </p>
          {stage.key === "cancelled" ? (
            <p className="mt-4 text-[15px] leading-snug text-slate-700">
              Nothing will be delivered or collected for it.
              {walletReturned > 0 && <span className="font-medium text-emerald-700 tabular-nums"> {inr(walletReturned)} is back in your wallet.</span>}
            </p>
          ) : (
            <div className="mt-7"><OrderTracker step={stage.step} /></div>
          )}
        </section>

        {returns.length > 0 && (
          <section aria-label="Returned items" className="rounded-2xl bg-cement-50 p-5">
            <h2 className={heading}>Returned items</h2>
            <ul className="mt-1 divide-y divide-cement-200 text-sm leading-snug text-slate-600">
              {returns.map((ret) => (
                <li key={ret.id} className="py-3 last:pb-0">
                  <p className="break-words font-medium text-navy-950">{(ret.returnItems || []).map(returnedItemText).join(", ")}</p>
                  <p className="mt-0.5">{formatDateTimeIST(ret.createdAt)}</p>
                  <p className="mt-0.5 font-medium text-navy-950 tabular-nums">Cash refund: {inr(ret.netRefundCash)}</p>
                  {Number(ret.cashbackDeducted) > 0 && <p className="mt-0.5 tabular-nums">{inr(ret.cashbackDeducted)} cashback already in your wallet was taken off the refund.</p>}
                </li>
              ))}
            </ul>
            {stage.key !== "cancelled" && walletReturned > 0 && <p className="mt-3 text-sm font-medium text-emerald-700 tabular-nums">{inr(walletReturned)} is back in your wallet.</p>}
          </section>
        )}

        <section aria-label="What you ordered" className="border-t-2 border-navy-950 pt-3">
          {shops.length > 0 && <h2 className="text-sm text-slate-600">From <span className="font-semibold text-navy-950">{shops.join(", ")}</span></h2>}
          <ul className="divide-y divide-cement-200">
            {items.map((item, i) => <Line key={item.id || i} item={item} onSale={products.some((p) => p.id === item.vendorProductId)} />)}
          </ul>
          <div className="mt-3 rounded-2xl bg-cement-50 p-5">
            <Bill
              mrpTotal={goods} goods={goods} coupon={discount > 0 ? { code: order.couponCode || "", amount: discount } : null} wallet={wallet}
              delivery={{ charge: deliveryFee }} total={total}
            />
            {cashText && <p className="mt-2 text-sm text-slate-600">{cashText}</p>}
          </div>
        </section>

        <section aria-labelledby="order-address">
          <h2 id="order-address" className={heading}>Delivery address</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
            {address.fullName && <span className="block font-medium text-navy-950">{address.fullName}</span>}
            <span className="block break-words">{address.line || address.street || "Your site"}</span>
            <span className="block tabular-nums">{address.city || order.districtName} {address.pincode}</span>
            {address.phone && <span className="block tabular-nums">{address.phone}</span>}
          </p>
        </section>

        <OrderHelp order={order} />

        {canCustomerCancel(order.status) && (
          <button
            type="button" onClick={askCancel} disabled={cancelling}
            className="h-12 w-full cursor-pointer rounded-xl text-sm font-semibold text-rose-700 ring-1 ring-inset ring-rose-200 transition-colors hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {cancelling ? "Cancelling…" : "Cancel order"}
          </button>
        )}
      </div>
    </OrderPageFrame>
  );
}
