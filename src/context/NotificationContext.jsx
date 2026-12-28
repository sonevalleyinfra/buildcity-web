import { createContext, useContext, useEffect, useState } from "react";
import { authFetch } from "../config/authFetch";
import { saveToServer } from "../config/saveToServer";
import { broadcastTitle, readNotice } from "../utils/noticeType";
import { useAuth } from "./AuthContext";
import { API_BASE_URL } from "../config/api";
import { playOrderAlertChime } from "../utils/orderAlertSound";
import { initCustomerPushNotifications } from "../utils/pushNotifications";
import { ChevronRightIcon, CloseIcon, MegaphoneIcon, PackageIcon, RupeeIcon, TagIcon } from "../components/ui/Icons";

const NotificationContext = createContext(null);

const TOAST_KINDS = {
  offer: { label: "Offer", icon: TagIcon },
  price: { label: "Price update", icon: RupeeIcon },
  order: { label: "Order update", icon: PackageIcon },
  info: { label: "Announcement", icon: MegaphoneIcon },
};

function NoticeToast({ notice, onClose }) {
  const { label, icon: KindIcon } = TOAST_KINDS[notice.type] || TOAST_KINDS.info;
  return (
    <div role="status" className="bc-rise-in fixed right-4 top-4 z-[9999] w-[calc(100%-2rem)] max-w-sm sm:right-6 sm:top-6">
      <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
          <KindIcon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-slate-500">{label}</p>
          <p className="mt-0.5 text-sm font-semibold leading-snug text-navy-950">{notice.title}</p>
          <p className="mt-1 text-sm leading-snug text-slate-600">{notice.message}</p>
          {notice.link && (
            <a href={notice.link} onClick={onClose} className="mt-2 inline-flex items-center gap-0.5 text-sm font-semibold text-brand-700 hover:text-brand-600">
              View details
              <ChevronRightIcon className="h-4 w-4" />
            </a>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss"
          className="-mr-2 -mt-2 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function NotificationProvider({ children }) {
  const { user } = useAuth();

  // Har user ke notifications ko alag rakhne ki storage key
  const userIdent = user?.phone
    ? user.phone.replace(/\D/g, "").slice(-10)
    : user?.id
    ? user.id
    : "guest";

  const storageKey = `buildcity_notifs_${userIdent}`;
  const readKey = `buildcity_read_notifs_${userIdent}`;
  const dismissedKey = `buildcity_dismissed_notifs_${userIdent}`;
  const seenToastsKey = `buildcity_seen_toasts_${userIdent}`;
  const orderNotifsKey = `buildcity_order_notifs_${userIdent}`;

  const userRole = (user?.role || "").toLowerCase();
  const isStaff = userRole === "admin" || userRole === "vendor" || userRole === "dr";
  const isAdmin = userRole === "admin";

  const [notifications, setNotifications] = useState([]);
  const [isSending, setIsSending] = useState(false);
  const [isLoadingNotifs, setIsLoadingNotifs] = useState(false);
  const [toastNotif, setToastNotif] = useState(null);

  // Delete ya dismiss kiye notifications ki set nikalna
  const getDismissedSet = () => {
    try {
      const arr = JSON.parse(localStorage.getItem(dismissedKey) || "[]");
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  };

  // Check karna ki ye notification pehle dismiss ho chuka hai ya nahi
  const isDismissed = (notif, dismissedSet = getDismissedSet()) => {
    if (!notif) return true;
    if (notif.id && dismissedSet.has(notif.id)) return true;
    const sig = `${(notif.title || "").trim()}_${(notif.message || "").trim()}`;
    if (dismissedSet.has(sig)) return true;
    return false;
  };

  // Sirf customer ko popup toast dikhana aur ek bar hi dikhana
  const showToast = (notif) => {
    if (!user || isStaff || !notif) return;

    let seenSet = new Set();
    try {
      seenSet = new Set(JSON.parse(localStorage.getItem(seenToastsKey) || "[]"));
    } catch {}

    const notifSig = notif.id || `${notif.title}_${notif.message}`;
    if (seenSet.has(notifSig) || isDismissed(notif)) {
      return; // Pehle hi toast dikh chuka hai
    }

    seenSet.add(notifSig);
    try {
      localStorage.setItem(seenToastsKey, JSON.stringify(Array.from(seenSet)));
    } catch {}

    // Audio chime on web & app for customer notifications
    try {
      playOrderAlertChime();
    } catch (e) {
      console.warn("Chime audio playback note:", e);
    }

    setToastNotif(notif);
    setTimeout(() => {
      setToastNotif((curr) => (curr?.id === notif.id ? null : curr));
    }, 6000);
  };

  // Database se notifications fetch karne ka function
  const fetchDbNotifications = async (showLoading = false) => {
    if (!user) {
      setNotifications([]);
      return;
    }
    if (showLoading) setIsLoadingNotifs(true);
    try {
      let dbList = [];

      // 1. Server database se notifications lao
      if (user) {
        try {
          const res = await authFetch(`${API_BASE_URL}/api/v1/notifications/me`);
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data)) dbList = data;
          }
        } catch {}
      }

      const dismissedSet = getDismissedSet();
      let readIds = new Set();
      try {
        readIds = new Set(JSON.parse(localStorage.getItem(readKey) || "[]"));
      } catch {}

      const formattedDb = dbList
        .filter((n) => !isDismissed(n, dismissedSet))
        .map((n) => {
          const { type, title } = readNotice(n);
          return {
            id: n.id,
            title,
            message: n.message,
            link: n.link || (type === "order" ? "/orders" : "/categories"),
            timestamp: new Date(n.createdAt).getTime() || Date.now(),
            read: Boolean(n.isRead) || readIds.has(n.id),
            type,
          };
        });

      // User ke private confirmed order notifications load karo
      let localOrders = [];
      if (!isStaff) {
        try {
          const rawOrders = JSON.parse(localStorage.getItem(orderNotifsKey) || "[]");
          if (Array.isArray(rawOrders)) {
            localOrders = rawOrders
              .filter((o) => !isDismissed(o, dismissedSet))
              .map((o) => ({ ...o, read: readIds.has(o.id) || o.read }));
          }
        } catch {}
      }

      // Dono sources ke notifications combine karo
      const combined = isStaff && !isAdmin ? [] : [...localOrders, ...formattedDb];
      const unique = Array.from(new Map(combined.map((x) => [x.id || `${x.title}_${x.message}`, x])).values())
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

      setNotifications((prev) => {
        const prevIds = new Set(prev.map((p) => p.id));
        const newItems = unique.filter((f) => !prevIds.has(f.id) && !f.read);

        // The order lists and the open order page load again
        if (!isStaff && newItems.some((n) => n.type === "order")) {
          setTimeout(() => window.dispatchEvent(new CustomEvent("buildcity_order_notification")), 0);
        }

        if (newItems.length > 0 && prev.length > 0 && !isStaff) {
          showToast(newItems[0]);
        }

        if (storageKey) {
          try { localStorage.setItem(storageKey, JSON.stringify(unique)); } catch {}
        }
        return unique;
      });
    } catch (err) {
      console.warn("DB notification fetch note:", err.message);
    } finally {
      if (showLoading) setIsLoadingNotifs(false);
    }
  };

  // Sabhi browser tabs me real-time broadcast channel
  useEffect(() => {
    let bc = null;
    try {
      if (typeof window !== "undefined" && "BroadcastChannel" in window) {
        bc = new BroadcastChannel("buildcity_notifications_channel");
        bc.onmessage = (event) => {
          if (event.data && event.data.type === "NEW_NOTIFICATION") {
            if (!isStaff) {
              const incoming = event.data.notification;
              if (!isDismissed(incoming)) {
                setNotifications((prev) => [incoming, ...prev.filter((p) => p.id !== incoming.id)]);
                showToast(incoming);
              }
            }
          }
        };
      }
    } catch {}

    return () => {
      if (bc) bc.close();
    };
  }, [isStaff, dismissedKey]);

  // App start par notifications load karna aur polling setup
  useEffect(() => {
    if (!user) {
      setNotifications([]);
      return;
    }

    const dismissedSet = getDismissedSet();
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setNotifications(parsed.filter((n) => !isDismissed(n, dismissedSet)));
        } else {
          setNotifications([]);
        }
      } else {
        setNotifications([]);
      }
    } catch {
      setNotifications([]);
    }

    fetchDbNotifications();

    // Tab visible hone par real-time polling (every 20s for fresh order updates)
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        fetchDbNotifications();
      }
    }, 20000);

    const handleFocus = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        fetchDbNotifications();
      }
    };

    window.addEventListener("focus", handleFocus);
    window.addEventListener("visibilitychange", handleFocus);
    window.addEventListener("buildcity_notifications_updated", handleFocus);
    window.addEventListener("buildcity_orders_updated", handleFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("visibilitychange", handleFocus);
      window.removeEventListener("buildcity_notifications_updated", handleFocus);
      window.removeEventListener("buildcity_orders_updated", handleFocus);
    };
  }, [storageKey, user]);

  // Customer push notification registration with backend (for native app & background pushes)
  useEffect(() => {
    if (user?.id && !isStaff) {
      initCustomerPushNotifications(user.id, { phone: user.phone || "" }).catch(() => {});
    }
  }, [user?.id, user?.phone, isStaff]);

  // Naya order confirm ya event notification add karne ka function
  // quiet: only into the list, when the page itself already says it
  const addNotification = ({ id, title, message, type = "info", link = null, quiet = false }) => {
    const notifId = id || "n-" + Date.now() + "-" + Math.random().toString(36).substring(2, 6);
    const newNotif = {
      id: notifId,
      title,
      message,
      link,
      timestamp: Date.now(),
      read: false,
      type,
    };

    const dismissedSet = getDismissedSet();
    if (isDismissed(newNotif, dismissedSet)) return newNotif;

    setNotifications((prev) => {
      const updated = [newNotif, ...prev.filter((p) => p.id !== notifId)];
      if (storageKey) {
        try { localStorage.setItem(storageKey, JSON.stringify(updated)); } catch {}
      }
      return updated;
    });

    // Sirf customer ke private storage me save karo
    if (type === "order" || (title || "").toLowerCase().includes("order")) {
      try {
        const prevOrders = JSON.parse(localStorage.getItem(orderNotifsKey) || "[]");
        localStorage.setItem(orderNotifsKey, JSON.stringify([newNotif, ...prevOrders.filter((o) => o.id !== notifId)]));
      } catch {}
    }

    // Customer ko turant toast notification dikhao
    if (!quiet) showToast(newNotif);

    // Agar offer broadcast hai toh sabhi tabs me bhejo
    if (type !== "order") {
      try {
        if (typeof window !== "undefined" && "BroadcastChannel" in window) {
          const bc = new BroadcastChannel("buildcity_notifications_channel");
          bc.postMessage({ type: "NEW_NOTIFICATION", notification: newNotif });
          bc.close();
        }
      } catch {}
    }

    return newNotif;
  };

  // Admin message to every customer. Throws when the server did not save it.
  // It appears in the app and on the website; it is not a phone push.
  const sendBroadcastNotification = async ({ title, message, type = "offer" }) => {
    setIsSending(true);
    try {
      const { notification } = await saveToServer("POST", "/api/v1/notifications", { title: broadcastTitle(title, type), message, type });
      const sent = {
        id: notification.id,
        title,
        message,
        timestamp: Date.now(),
        read: false,
        type,
        link: "/categories",
        isBroadcast: true,
      };
      if (isAdmin) setNotifications((prev) => [sent, ...prev.filter((p) => p.id !== sent.id)]);

      try {
        if (typeof window !== "undefined" && "BroadcastChannel" in window) {
          const bc = new BroadcastChannel("buildcity_notifications_channel");
          bc.postMessage({ type: "NEW_NOTIFICATION", notification: sent });
          bc.close();
        }
      } catch {}
    } finally {
      setIsSending(false);
    }
  };

  const markAsRead = async (id) => {
    if (!id) return;
    try {
      const readIds = JSON.parse(localStorage.getItem(readKey) || "[]");
      if (!readIds.includes(id)) {
        readIds.push(id);
        localStorage.setItem(readKey, JSON.stringify(readIds));
      }
    } catch {}

    setNotifications((prev) => {
      const updated = prev.map((n) => (n.id === id ? { ...n, read: true } : n));
      if (storageKey) {
        try { localStorage.setItem(storageKey, JSON.stringify(updated)); } catch {}
      }
      return updated;
    });

    if (id && id.length > 20) {
      try {
        await authFetch(`${API_BASE_URL}/api/v1/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" });
      } catch {}
    }
  };

  const markAllAsRead = async () => {
    try {
      const currentIds = notifications.map((n) => n.id).filter(Boolean);
      const prevIds = JSON.parse(localStorage.getItem(readKey) || "[]");
      const merged = Array.from(new Set([...prevIds, ...currentIds]));
      localStorage.setItem(readKey, JSON.stringify(merged));
    } catch {}

    setNotifications((prev) => {
      const updated = prev.map((n) => ({ ...n, read: true }));
      if (storageKey) {
        try { localStorage.setItem(storageKey, JSON.stringify(updated)); } catch {}
      }
      return updated;
    });

    if (user) {
      try {
        await authFetch(`${API_BASE_URL}/api/v1/notifications/read-all`, { method: "PATCH" });
      } catch (err) {
        console.warn("Backend mark-all-read notice:", err.message);
      }
    }
  };

  // saare notifications ko permanently clear karne ka logic, taaki dubara na dikhe
  const clearAllNotifications = async () => {
    try {
      const prevDismissed = JSON.parse(localStorage.getItem(dismissedKey) || "[]");
      const currentIds = notifications.map((n) => n.id).filter(Boolean);
      const currentSigs = notifications.map((n) => `${(n.title || "").trim()}_${(n.message || "").trim()}`);
      const allToDismiss = Array.from(new Set([...prevDismissed, ...currentIds, ...currentSigs]));

      localStorage.setItem(dismissedKey, JSON.stringify(allToDismiss));
      localStorage.setItem(orderNotifsKey, JSON.stringify([]));
      localStorage.setItem(storageKey, JSON.stringify([]));
    } catch {}

    setNotifications([]);

    try {
      await authFetch(`${API_BASE_URL}/api/v1/notifications`, { method: "DELETE" });
    } catch {}
  };

  // kisi ek notification ko remove karne ke liye
  const removeNotification = async (id) => {
    const target = notifications.find((n) => n.id === id);
    try {
      const prevDismissed = JSON.parse(localStorage.getItem(dismissedKey) || "[]");
      const sig = target ? `${(target.title || "").trim()}_${(target.message || "").trim()}` : null;
      const updatedDismissed = Array.from(new Set([...prevDismissed, id, sig].filter(Boolean)));
      localStorage.setItem(dismissedKey, JSON.stringify(updatedDismissed));

      // agar order notification tha toh local order list se bhi hata dete hai
      const prevOrders = JSON.parse(localStorage.getItem(orderNotifsKey) || "[]");
      localStorage.setItem(orderNotifsKey, JSON.stringify(prevOrders.filter((o) => o.id !== id)));
    } catch {}

    setNotifications((prev) => {
      const updated = prev.filter((n) => n.id !== id);
      if (storageKey) {
        try { localStorage.setItem(storageKey, JSON.stringify(updated)); } catch {}
      }
      return updated;
    });

    if (isAdmin && id && id.length > 20) {
      try {
        await authFetch(`${API_BASE_URL}/api/v1/notifications/${encodeURIComponent(id)}`, { method: "DELETE" });
      } catch {}
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        addNotification,
        sendBroadcastNotification,
        isSending,
        markAsRead,
        markAllAsRead,
        clearAllNotifications,
        removeNotification,
        unreadCount,
        fetchDbNotifications,
        isLoadingNotifs,
      }}
    >
      {children}

      {toastNotif && <NoticeToast notice={toastNotif} onClose={() => setToastNotif(null)} />}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useNotifications must be used within a NotificationProvider");
  return ctx;
}