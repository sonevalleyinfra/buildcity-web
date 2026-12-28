import { useMemo, useState } from "react";
import LoadMoreButton from "../../components/LoadMoreButton";
import Navbar from "../../components/Navbar";
import OrderRow from "../../components/orders/OrderRow";
import EmptyState from "../../components/ui/EmptyState";
import { AlertIcon, ReceiptIcon } from "../../components/ui/Icons";
import MobileHeader from "../../components/ui/MobileHeader";
import { useAuth } from "../../context/AuthContext";
import { useOrders } from "../../context/OrderContext";
import { orderFilters, ordersByDay } from "../../utils/orderProgress";
import usePageTitle from "../../utils/usePageTitle";

// With only a few orders there is nothing to filter
const FILTER_FROM = 5;

function Loading() {
  return (
    <div role="status" aria-label="Loading orders" className="border-t-2 border-cement-200 pt-3">
      {[1, 2, 3].map((n) => (
        <div key={n} className="flex gap-4 border-b border-cement-200 py-4">
          <div className="bc-skeleton h-16 w-16 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2.5 pt-1">
            <div className="bc-skeleton h-4 w-3/5 rounded" />
            <div className="bc-skeleton h-3 w-2/5 rounded" />
            <div className="bc-skeleton h-3 w-1/3 rounded" />
          </div>
          <div className="bc-skeleton mt-1 h-4 w-16 rounded" />
        </div>
      ))}
    </div>
  );
}

export default function Orders() {
  const { orders, ordersState, fetchOrdersForCurrentRole, hasMoreOrders, loadingMoreOrders, loadMoreOrders } = useOrders();
  const { user } = useAuth();
  const [filter, setFilter] = useState("all");
  usePageTitle("My orders");

  const customerPhone = (user?.phone || "").trim();
  const customerId = user?.id;

  // Logged in customer ke hi orders dikhane ke liye filter
  const customerOrders = useMemo(() => {
    if (!customerPhone && !customerId) return orders || [];
    return (orders || []).filter((o) => {
      const oPhone = (o.userPhone || o.phone || o.customerPhone || o.customer?.phone || o.address?.phone || "").trim().replace(/\D/g, "");
      const cleanCust = customerPhone.replace(/\D/g, "");

      const oUserId = o.userId || o.customerId || o.customer?.id;

      if (customerId && oUserId && String(oUserId).toLowerCase() === String(customerId).toLowerCase()) {
        return true;
      }
      if (cleanCust && oPhone && (oPhone.includes(cleanCust.slice(-10)) || cleanCust.includes(oPhone.slice(-10)))) {
        return true;
      }
      return false;
    });
  }, [orders, customerPhone, customerId]);

  const filters = orderFilters(customerOrders);
  const chosen = filters.find((f) => f.value === filter) || filters[0];

  return (
    <div data-storefront className="min-h-screen w-full max-w-full overflow-x-clip bg-white pb-28 lg:pb-16">
      <div className="hidden lg:block"><Navbar /></div>
      <MobileHeader title="My orders" />

      <main className="bc-fade-in mx-auto max-w-3xl px-4 pt-5 sm:px-6 lg:pt-8">
        <h1 className="display mb-7 hidden text-[40px] text-navy-950 lg:block">My orders</h1>

        {customerOrders.length === 0 && ordersState === "loading" ? (
          <Loading />
        ) : customerOrders.length === 0 && ordersState === "failed" ? (
          <div role="alert">
            <EmptyState
              icon={AlertIcon}
              title="Your orders couldn't be loaded"
              description="This is a problem on our side or with your connection. Your orders are safe."
              actionLabel="Try again"
              onAction={fetchOrdersForCurrentRole}
            />
          </div>
        ) : customerOrders.length === 0 ? (
          <EmptyState
            icon={ReceiptIcon} title="No orders yet" description="When you order material, you can follow it here until it is at your site."
            actionLabel="Browse materials" actionTo="/categories"
          />
        ) : (
          <>
            {customerOrders.length >= FILTER_FROM && filters.length > 1 && (
              <div className="no-scrollbar -mx-4 mb-6 flex gap-2 overflow-x-auto px-4" role="group" aria-label="Show orders">
                {filters.map((f) => (
                  <button
                    key={f.value} type="button" aria-pressed={f === chosen} onClick={() => setFilter(f.value)}
                    className={`h-11 shrink-0 cursor-pointer whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition-colors ${f === chosen ? "bg-navy-950 text-white" : "bg-cement-100 text-navy-950 hover:bg-cement-200"}`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
            <div className="space-y-6">
              {ordersByDay(chosen.orders).map(({ day, orders: ofDay }) => (
                <section key={day} aria-label={day} className="border-t-2 border-navy-950 pt-3">
                  <h2 className="text-sm text-slate-600">{day}</h2>
                  <ul className="divide-y divide-cement-200">
                    {ofDay.map((order) => <OrderRow key={order.id} order={order} />)}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
        <LoadMoreButton hasMore={hasMoreOrders} loading={loadingMoreOrders} onClick={loadMoreOrders} />
      </main>
    </div>
  );
}
