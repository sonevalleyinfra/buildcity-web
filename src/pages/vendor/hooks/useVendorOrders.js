import { useState, useEffect, useMemo, useRef } from "react";
import { mergeOrderLists } from "../../../utils/orderPagination";
import { Capacitor } from "@capacitor/core";
import { notifyVendorNewOrder, playOrderAlertChime } from "../../../utils/orderAlertSound";
import { formatOrderNumber } from "../../../utils/formatId";
import { pricedLine } from "../orderView";

const ACTIVE_STATUSES = ["PENDING", "PROCESSING", "OUT_FOR_DELIVERY"];

const statusOf = (o) => String(o?.status || "PENDING").toUpperCase();

// While the tab is in the background its title says how many orders came in
let waitingInTab = 0;
let plainTitle = "";
const showInTabTitle = (count) => {
  if (document.visibilityState === "visible") return;
  if (waitingInTab === 0) {
    plainTitle = document.title;
    document.addEventListener("visibilitychange", () => {
      waitingInTab = 0;
      document.title = plainTitle;
    }, { once: true });
  }
  waitingInTab += count;
  document.title = `(${waitingInTab}) New order${waitingInTab > 1 ? "s" : ""}`;
};

// Runs after `ms` on screen: a notice that came while the tab was hidden is still there when the vendor returns
const afterSeen = (fn, ms) => {
  if (document.visibilityState === "visible") return setTimeout(fn, ms);
  document.addEventListener("visibilitychange", () => setTimeout(fn, ms), { once: true });
};

const PENDING_HIGHLIGHT_KEY = "buildcity_pending_highlight_order";
const PENDING_HIGHLIGHT_TIME_KEY = "buildcity_pending_highlight_time";
const cacheKey = (vendorId) => `buildcity_vendor_orders_${vendorId}`;

const readPendingHighlight = () => {
  try {
    const id = localStorage.getItem(PENDING_HIGHLIGHT_KEY);
    const time = Number(localStorage.getItem(PENDING_HIGHLIGHT_TIME_KEY) || 0);
    if (id && Date.now() - time < 300000) return id;
  } catch {}
  return null;
};

// The shop's own orders from the last visit, so the screen is never blank
const readCachedOrders = (vendorId) => {
  try {
    const saved = JSON.parse(localStorage.getItem(cacheKey(vendorId)) || "null");
    return Array.isArray(saved) ? saved : [];
  } catch {}
  return [];
};

/**
 * Vendor order feed: cache-first load, polling + event-driven sync, new-order alerts,
 * push-notification highlight, older-page pagination and status updates.
 */
export default function useVendorOrders({
  vendorId,
  shopName,
  isItemForThisVendor,
  contextOrders,
  fetchVendorOrdersPage,
  updateOrderStatus,
  ordersSummary,
  onHighlight,
  showAlert,
}) {
  const [fetchedVendorOrders, setFetchedVendorOrders] = useState(() => readCachedOrders(vendorId));
  const [state, setState] = useState(() => (fetchedVendorOrders.length > 0 ? "ready" : "loading")); // or "failed"
  const ordersLoaded = state === "ready";

  // Older (mostly completed) orders beyond the first page, loaded on demand
  const [olderVendorOrders, setOlderVendorOrders] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const olderPagesLoadedRef = useRef(false);

  const [newOrderAlert, setNewOrderAlert] = useState(null);
  const [highlightedOrderId, setHighlightedOrderId] = useState(null);
  const [saving, setSaving] = useState(null); // { orderId, status, from } while a change is on its way

  const highlightTimerRef = useRef(null);
  const knownOrderIdsRef = useRef(new Set());
  const initialLoadDoneRef = useRef(false);
  const lastStatusRef = useRef(new Map());
  const changedHereRef = useRef(new Set());
  const optimisticStatusMapRef = useRef(new Map());
  const syncRef = useRef(null);
  const onHighlightRef = useRef(onHighlight);
  onHighlightRef.current = onHighlight;

  const triggerOrderHighlight = (orderId) => {
    if (!orderId) return;
    onHighlightRef.current?.(orderId);
    setHighlightedOrderId(orderId);

    // Retry for up to 3s until the tile is in the DOM, then centre it
    let attempts = 0;
    const scrollInterval = setInterval(() => {
      attempts++;
      const el = document.getElementById(`vendor-order-${orderId}`) || document.querySelector(`[data-order-id="${orderId}"]`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        clearInterval(scrollInterval);
      } else if (attempts >= 12) {
        clearInterval(scrollInterval);
      }
    }, 250);

    // Highlight glow auto-dismisses after 5 seconds
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedOrderId((curr) => (curr === orderId ? null : curr));
      try {
        if (localStorage.getItem(PENDING_HIGHLIGHT_KEY) === String(orderId)) localStorage.removeItem(PENDING_HIGHLIGHT_KEY);
      } catch {}
    }, 5000);
  };

  // Smart sync: instant event sync + focus/visibility aware polling + loud alert on new orders
  useEffect(() => {
    let isMounted = true;

    const syncVendorOrders = async () => {
      try {
        const page = await fetchVendorOrdersPage(vendorId);
        const vOrds = page.orders;
        if (!isMounted || !Array.isArray(vOrds)) return;
        if (!olderPagesLoadedRef.current) {
          setCursor(page.nextCursor);
          setHasMore(page.hasMore);
        }

        if (initialLoadDoneRef.current) {
          const newlyArrived = vOrds.filter((o) => o?.id && !knownOrderIdsRef.current.has(o.id));
          if (newlyArrived.length > 0) {
            const latest = newlyArrived[0];
            // 🔔 Chime + vibration + native notification
            notifyVendorNewOrder(latest);
            setNewOrderAlert(latest);
            showInTabTitle(newlyArrived.length);
            afterSeen(() => setNewOrderAlert((curr) => (curr?.id === latest.id ? null : curr)), 5000);
          }

          // Cancelled by the customer, the DR or an admin: the shop must not send it out
          const cancelled = vOrds.filter((o) => {
            const before = lastStatusRef.current.get(o?.id);
            return statusOf(o) === "CANCELLED" && before && before !== "CANCELLED" && !changedHereRef.current.has(o.id);
          });
          if (cancelled.length > 0) {
            playOrderAlertChime();
            showAlert({
              title: cancelled.length === 1 ? "An order was cancelled" : `${cancelled.length} orders were cancelled`,
              message: `Please don't deliver ${cancelled.map((o) => formatOrderNumber(o)).join(", ")}. The stock is back in your shop.`,
              type: "warning",
            });
          }
        }
        vOrds.forEach((o) => o?.id && lastStatusRef.current.set(o.id, statusOf(o)));
        vOrds.forEach((o) => o?.id && knownOrderIdsRef.current.add(o.id));
        initialLoadDoneRef.current = true;

        // Keep in-flight optimistic statuses (≤20s old) from being overwritten by stale polls
        const now = Date.now();
        for (const [id, data] of optimisticStatusMapRef.current.entries()) {
          if (now - data.timestamp > 20000) optimisticStatusMapRef.current.delete(id);
        }
        const cleanVOrds = vOrds.map((o) =>
          o?.id && optimisticStatusMapRef.current.has(o.id) ? { ...o, status: optimisticStatusMapRef.current.get(o.id).status } : o
        );

        setFetchedVendorOrders((prev) =>
          prev.length === cleanVOrds.length && JSON.stringify(prev) === JSON.stringify(cleanVOrds) ? prev : cleanVOrds
        );
        try {
          localStorage.setItem(cacheKey(vendorId), JSON.stringify(cleanVOrds));
        } catch {}
        setState("ready");

        const pendingId = readPendingHighlight();
        if (pendingId) triggerOrderHighlight(pendingId);
      } catch {
        // What is on screen stays; the next poll tries again
        if (isMounted) setState((s) => (s === "ready" ? s : "failed"));
      }
    };
    syncRef.current = syncVendorOrders;

    const pendingId = readPendingHighlight();
    if (pendingId) triggerOrderHighlight(pendingId);

    syncVendorOrders();

    // 60s fallback poll. In a browser it goes on in a background tab, because only this poll tells the shop about a new
    // order there; the phone app gets a push instead.
    const interval = setInterval(() => {
      if (document.visibilityState === "visible" || !Capacitor.isNativePlatform()) syncVendorOrders();
    }, 60000);

    const handleFocus = () => {
      if (document.visibilityState === "visible") syncVendorOrders();
    };
    const handleOrderEvent = () => syncVendorOrders();
    // The notification asks for a sync as well, so an order that isn't in the list yet follows at once
    const handleHighlightEvent = (e) => e.detail?.orderId && triggerOrderHighlight(e.detail.orderId);

    window.addEventListener("focus", handleFocus);
    window.addEventListener("visibilitychange", handleFocus);
    window.addEventListener("buildcity_orders_updated", handleOrderEvent);
    window.addEventListener("buildcity_order_placed", handleOrderEvent);
    window.addEventListener("buildcity_order_highlight", handleHighlightEvent);

    return () => {
      isMounted = false;
      clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("visibilitychange", handleFocus);
      window.removeEventListener("buildcity_orders_updated", handleOrderEvent);
      window.removeEventListener("buildcity_order_placed", handleOrderEvent);
      window.removeEventListener("buildcity_order_highlight", handleHighlightEvent);
    };
  }, [vendorId, shopName]);

  // Appends the next page of older orders (marked known so they never trigger a new-order alert)
  const loadMore = async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchVendorOrdersPage(vendorId, cursor);
      page.orders.forEach((o) => o?.id && knownOrderIdsRef.current.add(o.id));
      olderPagesLoadedRef.current = true;
      setOlderVendorOrders((prev) => mergeOrderLists(prev, page.orders));
      setCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } catch (err) {
      console.warn("Load more vendor orders note:", err.message);
    } finally {
      setLoadingMore(false);
    }
  };

  // Strict isolation: the vendor endpoint is authoritative; context orders are only a pre-load fallback
  const vendorOrders = useMemo(() => {
    const candidates =
      fetchedVendorOrders.length > 0
        ? olderVendorOrders.length > 0
          ? mergeOrderLists(fetchedVendorOrders, olderVendorOrders)
          : fetchedVendorOrders
        : ordersLoaded
        ? []
        : (contextOrders || []).filter((o) => Array.isArray(o.items) && o.items.some(isItemForThisVendor));

    const byId = new Map();
    candidates.forEach((o) => o?.id && !byId.has(o.id) && byId.set(o.id, o));
    const fetchedIds = new Set(fetchedVendorOrders.map((f) => f.id));

    return Array.from(byId.values())
      .map((o) => {
        if (!Array.isArray(o.items) || o.items.length === 0) return null;
        let myItems = o.items.filter(isItemForThisVendor);
        // Orders from the vendor endpoint already contain only this vendor's items
        if (myItems.length === 0 && (ordersLoaded || fetchedIds.has(o.id))) myItems = o.items;
        if (myItems.length === 0) return null;

        const vendorItemsTotal = myItems.reduce((acc, it) => acc + pricedLine(it), 0);
        const totalItemsInOrder = o.allOrderItemsCount || o.totalOrderItemsCount || o.items.length;
        const isSingleVendor = myItems.length === totalItemsInOrder;
        const deliveryFee = Number(o.deliveryFee ?? o.deliveryCharge ?? 49) || 0;
        const discount = Number(o.discountAmount || 0);

        // Agar single vendor order hai ya real totalAmount present hai, toh customer bill ka true total lo
        let orderTotal;
        if (isSingleVendor && (o.totalAmount || o.total)) {
          orderTotal = Number(o.totalAmount || o.total);
        } else if (o.totalAmount && Number(o.totalAmount) > 0) {
          orderTotal = Number(o.totalAmount);
        } else {
          orderTotal = Math.max(0, vendorItemsTotal + (isSingleVendor ? deliveryFee : 0) - discount);
        }

        return {
          ...o,
          status: saving?.orderId === o.id ? saving.from : o.status,
          items: myItems,
          totalAmount: orderTotal,
          total: orderTotal,
          vendorItemsTotal: o.vendorItemsTotal || vendorItemsTotal,
          isPartialOrder: o.isPartialOrder ?? !isSingleVendor,
          totalOrderItemsCount: totalItemsInOrder,
        };
      })
      .filter(Boolean);
  }, [fetchedVendorOrders, olderVendorOrders, ordersLoaded, contextOrders, isItemForThisVendor, saving]);

  // The card stays where it is until this is over, also when the answer comes at once: otherwise the second tap of a
  // double tap would accept the next order, which moves up into its place
  const changeStatus = async (orderId, status) => {
    setSaving({ orderId, status, from: statusOf(vendorOrders.find((o) => o.id === orderId)) });
    changedHereRef.current.add(orderId);
    try {
      await Promise.all([updateOrderStatus(orderId, status), new Promise((resolve) => setTimeout(resolve, 700))]);
      optimisticStatusMapRef.current.set(orderId, { status, timestamp: Date.now() });
      const apply = (list) => list.map((o) => (o.id === orderId ? { ...o, status } : o));
      setFetchedVendorOrders((prev) => {
        const updated = apply(prev);
        try {
          localStorage.setItem(cacheKey(vendorId), JSON.stringify(updated));
        } catch {}
        return updated;
      });
      setOlderVendorOrders(apply);
      return true;
    } catch (err) {
      changedHereRef.current.delete(orderId);
      showAlert({ title: "Couldn't update status", message: err.message || "Please try again.", type: "warning" });
      return false;
    } finally {
      setSaving(null);
    }
  };

  // Paginated totals come from the server summary; Math.max keeps just-updated orders visible
  const stats = useMemo(() => {
    const byStatus = (s) => vendorOrders.filter((o) => (o.status || "PENDING").toUpperCase() === s).length;
    const loadedRevenue = vendorOrders.reduce((sum, o) => {
      const st = (o.status || "").toUpperCase();
      return st === "DELIVERED" || st === "COMPLETED" ? sum + (Number(o.totalAmount || o.total || 0) || 0) : sum;
    }, 0);
    const loadedCompleted = byStatus("DELIVERED") + byStatus("COMPLETED") + byStatus("CANCELLED");
    const summary = ordersSummary?.revenueBasis === "delivered_vendor_items" ? ordersSummary : null;

    return {
      activeCount: vendorOrders.filter((o) => ACTIVE_STATUSES.includes((o.status || "").toUpperCase())).length,
      pendingCount: byStatus("PENDING"),
      totalRevenue: summary ? Math.max(summary.totalRevenue, loadedRevenue) : loadedRevenue,
      totalCount: summary ? Math.max(summary.totalOrders, vendorOrders.length) : vendorOrders.length,
      completedCount: summary
        ? Math.max((summary.byStatus?.DELIVERED || 0) + (summary.byStatus?.COMPLETED || 0) + (summary.byStatus?.CANCELLED || 0), loadedCompleted)
        : loadedCompleted,
    };
  }, [vendorOrders, ordersSummary]);

  return {
    vendorOrders,
    state,
    retry: () => {
      setState("loading");
      syncRef.current();
    },
    stats,
    hasMore,
    loadingMore,
    loadMore,
    changeStatus,
    saving,
    highlightedOrderId,
    triggerOrderHighlight,
    newOrderAlert,
    dismissNewOrderAlert: () => setNewOrderAlert(null),
  };
}
