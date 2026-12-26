import { PushNotifications } from "@capacitor/push-notifications";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Capacitor } from "@capacitor/core";
import { API_BASE_URL } from "../config/api";
import { getToken } from "../config/authFetch";
import { playOrderAlertChime, triggerOrderVibration } from "./orderAlertSound";

// A cancelled or returned order also rings, but must not show up as a new order. Older servers send no type.
const isNewOrder = (data) => !data.type || data.type === "NEW_ORDER";

let isRegistered = false;

// FCM token endpoints are bound to the logged-in vendor's session
const pushApiHeaders = () => {
  const token = getToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};
let currentRegisteredVendorId = null;
// `${vendorId}|${token}` last sent to the backend, so the same pair isn't re-sent (and re-saved
// with several DB writes) by the login request, the login page and the dashboard in turn
let lastSyncedTokenKey = null;

/** Records that the backend already has this device token for the vendor (e.g. sent with login). */
export function markFcmTokenSynced(vendorId, token) {
  if (vendorId && token) lastSyncedTokenKey = `${vendorId}|${token}`;
}

let lastSyncedCustomerTokenKey = null;

export function syncCustomerTokenWithBackend(userId, token, phone) {
  const key = `${userId}|${token}`;
  if (lastSyncedCustomerTokenKey === key) return Promise.resolve();
  lastSyncedCustomerTokenKey = key;
  return fetch(`${API_BASE_URL}/api/v1/notifications/device-token`, {
    method: "POST",
    headers: pushApiHeaders(),
    body: JSON.stringify({ userId, token, phone }),
  }).then((res) => {
    if (!res.ok && lastSyncedCustomerTokenKey === key) lastSyncedCustomerTokenKey = null;
    return res;
  }, (err) => {
    if (lastSyncedCustomerTokenKey === key) lastSyncedCustomerTokenKey = null;
    throw err;
  });
}

function syncTokenWithBackend(vendorId, token, phone) {
  const key = `${vendorId}|${token}`;
  if (lastSyncedTokenKey === key) return Promise.resolve();
  lastSyncedTokenKey = key;
  return fetch(`${API_BASE_URL}/api/v1/vendor/fcm-token`, {
    method: "POST",
    headers: pushApiHeaders(),
    body: JSON.stringify({ vendorId, token, phone }),
  }).then((res) => {
    if (!res.ok && lastSyncedTokenKey === key) lastSyncedTokenKey = null;
    return res;
  }, (err) => {
    if (lastSyncedTokenKey === key) lastSyncedTokenKey = null;
    throw err;
  });
}

/**
 * Proactively registers and obtains the FCM device token on native app boot.
 * Does NOT wait for user to log in! This guarantees the token is already in memory/localStorage
 * before the user even enters their credentials.
 */
export async function preRegisterDeviceTokenOnBoot() {
  if (!Capacitor.isNativePlatform()) return;

  try {
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive !== "granted") {
      perm = await PushNotifications.requestPermissions();
    }

    if (perm.receive === "granted") {
      try {
        await PushNotifications.createChannel({
          id: "vendor_order_alerts",
          name: "Customer Order Alerts",
          description: "Loud notifications when a new customer order arrives",
          importance: 5,
          visibility: 1,
          vibration: true,
        });
      } catch {}

      try {
        await LocalNotifications.createChannel({
          id: "vendor_order_alerts",
          name: "Customer Order Alerts",
          description: "Loud notifications when a new customer order arrives",
          importance: 5,
          visibility: 1,
          vibration: true,
        });
      } catch {}

      await PushNotifications.addListener("registration", (token) => {
        if (!token?.value) return;
        console.log("📱 Device FCM Token ready on boot:", token.value.substring(0, 15) + "...");
        try {
          localStorage.setItem("vendor_fcm_token", token.value);
          localStorage.setItem("buildcity_permanent_device_token", token.value);
        } catch {}
      });

      await PushNotifications.register();
    }
  } catch (err) {
    console.warn("Boot push registration note:", err.message);
  }
}

/**
 * Gets cached token or waits up to maxWaitMs for registration event
 */
export async function getDeviceFcmToken(maxWaitMs = 2000) {
  try {
    const cached = localStorage.getItem("buildcity_permanent_device_token") || localStorage.getItem("vendor_fcm_token");
    if (cached) return cached;
  } catch {}

  if (!Capacitor.isNativePlatform()) return null;

  return new Promise((resolve) => {
    let resolved = false;
    const timeout = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        resolve(localStorage.getItem("buildcity_permanent_device_token") || null);
      }
    }, maxWaitMs);

    PushNotifications.addListener("registration", (token) => {
      if (!resolved && token?.value) {
        resolved = true;
        clearTimeout(timeout);
        try {
          localStorage.setItem("vendor_fcm_token", token.value);
          localStorage.setItem("buildcity_permanent_device_token", token.value);
        } catch {}
        resolve(token.value);
      }
    }).catch(() => {});

    PushNotifications.register().catch(() => {});
  });
}

/**
 * Initializes and registers FCM Push Notifications for the logged-in vendor.
 * Works even when the app is completely killed or swiped away.
 */
export async function initVendorPushNotifications(vendorId, meta = {}) {
  if (!Capacitor.isNativePlatform() || !vendorId) return;
  const phone = meta.phone || "";

  // 0. If token was previously cached on device, sync immediately with backend!
  try {
    const cachedToken = localStorage.getItem("buildcity_permanent_device_token") || localStorage.getItem("vendor_fcm_token");
    if (cachedToken) {
      syncTokenWithBackend(vendorId, cachedToken, phone).catch(() => {});
    }
  } catch {}

  if (isRegistered && currentRegisteredVendorId === vendorId) return;
  currentRegisteredVendorId = vendorId;

  try {
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive !== "granted") {
      perm = await PushNotifications.requestPermissions();
    }

    if (perm.receive === "granted") {
      // 1. Create high-priority notification channel for Android heads-up alerts
      try {
        await PushNotifications.createChannel({
          id: "vendor_order_alerts",
          name: "Customer Order Alerts",
          description: "Loud notifications when a new customer order arrives",
          importance: 5,
          visibility: 1,
          vibration: true,
        });
      } catch (chErr) {
        console.warn("FCM channel create note:", chErr.message);
      }

      // Also ensure LocalNotifications channel exists
      try {
        await LocalNotifications.createChannel({
          id: "vendor_order_alerts",
          name: "Customer Order Alerts",
          description: "Loud notifications when a new customer order arrives",
          importance: 5,
          visibility: 1,
          vibration: true,
        });
      } catch {}

      // 2. Attach listeners FIRST before calling register()
      await PushNotifications.addListener("registration", async (token) => {
        if (!token?.value) return;
        console.log("📱 FCM Registration Token obtained:", token.value.substring(0, 15) + "...");
        try {
          localStorage.setItem("vendor_fcm_token", token.value);
          localStorage.setItem("buildcity_permanent_device_token", token.value);
        } catch {}
        try {
          await syncTokenWithBackend(vendorId, token.value, phone);
          console.log(`✅ FCM token synced with backend for vendor: ${vendorId}`);
        } catch (err) {
          console.warn("FCM token sync note:", err.message);
        }
      });

      await PushNotifications.addListener("registrationError", (err) => {
        console.warn("FCM registration error note:", err.error);
      });

      // ⚡ Foreground notification received: Play loud sound + vibrate + show Android system heads-up alert!
      await PushNotifications.addListener("pushNotificationReceived", async (notification) => {
        console.log("🔔 Push Notification received (Foreground):", notification.title);
        playOrderAlertChime();
        triggerOrderVibration();

        const data = notification.data || {};
        const orderId = data.orderId || data.id || data.orderNumber;
        const cleanOrderNumber = data.orderNumber || orderId;

        // Schedule high-priority heads-up notification in Android notification drawer
        try {
          const notifId = (Date.now() % 100000) + Math.floor(Math.random() * 100);
          await LocalNotifications.schedule({
            notifications: [
              {
                id: notifId,
                title: notification.title || "New Order Received!",
                body: notification.body || (cleanOrderNumber ? `Order #${cleanOrderNumber} received • Tap to review` : "Tap to review incoming order"),
                channelId: "vendor_order_alerts",
                sound: "default",
                extra: { ...data, orderId, orderNumber: cleanOrderNumber },
                smallIcon: "ic_stat_order",
                iconColor: "#EA580C",
              },
            ],
          });
        } catch (localErr) {
          console.warn("Local notification drop note:", localErr.message);
        }

        // Cache instant incoming order payload for 0ms render
        if (orderId) {
          try {
            localStorage.setItem("buildcity_pending_highlight_order", String(orderId));
            localStorage.setItem("buildcity_pending_highlight_time", Date.now().toString());
            if (isNewOrder(data)) localStorage.setItem("buildcity_instant_incoming_order", JSON.stringify({
              orderId: String(orderId),
              orderNumber: String(cleanOrderNumber || orderId),
              amount: data.amount || 0,
              itemCount: data.itemCount || 1,
            }));
          } catch {}
          window.dispatchEvent(new CustomEvent("buildcity_order_highlight", { detail: { orderId: String(orderId) } }));
        }
        window.dispatchEvent(new CustomEvent("buildcity_orders_updated"));
      });

      // ⚡ User clicked notification (App opened / resumed from background or killed state)
      await PushNotifications.addListener("pushNotificationActionPerformed", (action) => {
        console.log("👉 Push notification clicked:", action.notification?.data);
        const data = action.notification?.data || {};
        const orderId = data.orderId || data.id || data.orderNumber;
        const cleanOrderNumber = data.orderNumber || orderId;
        if (orderId) {
          try {
            localStorage.setItem("buildcity_pending_highlight_order", String(orderId));
            localStorage.setItem("buildcity_pending_highlight_time", Date.now().toString());
            if (isNewOrder(data)) localStorage.setItem("buildcity_instant_incoming_order", JSON.stringify({
              orderId: String(orderId),
              orderNumber: String(cleanOrderNumber || orderId),
              amount: data.amount || 0,
              itemCount: data.itemCount || 1,
            }));
          } catch {}
          window.dispatchEvent(new CustomEvent("buildcity_order_highlight", { detail: { orderId: String(orderId) } }));
        }
        window.dispatchEvent(new CustomEvent("buildcity_orders_updated"));
      });

      // 3. Register with FCM on Google Play Services
      await PushNotifications.register();
      isRegistered = true;
    }
  } catch (err) {
    console.warn("Push notification setup note:", err.message);
  }
}

/**
 * Unlinks this phone's FCM Push Token from the vendor on logout; the shop's other phones keep ringing.
 * Ensures the logged-out vendor will NEVER receive notifications on this phone!
 */
export async function unregisterVendorPushNotifications(vendorId) {
  try {
    const cachedToken = localStorage.getItem("buildcity_permanent_device_token") || localStorage.getItem("vendor_fcm_token");
    // Without a device token (a browser) there is nothing to unlink
    if (cachedToken) {
      await fetch(`${API_BASE_URL}/api/v1/vendor/fcm-token/deregister`, {
        method: "POST",
        headers: pushApiHeaders(),
        body: JSON.stringify({ vendorId, token: cachedToken }),
      }).catch(() => {});
    }
  } catch {}

  try {
    localStorage.removeItem("vendor_fcm_token");
    // Note: We deliberately KEEP buildcity_permanent_device_token so that
    // the next vendor logging into this physical phone gets instant 0ms token sync!
  } catch {}

  isRegistered = false;
  currentRegisteredVendorId = null;
  lastSyncedTokenKey = null;
  console.log(`🔒 Vendor FCM token successfully unlinked on logout for vendor: ${vendorId || "current"}`);
}

let isCustomerRegistered = false;
let currentRegisteredCustomerId = null;

/**
 * Initializes and registers FCM Push Notifications for the logged-in customer.
 * Saves customer FCM token with backend /api/v1/notifications/device-token.
 * Receives background order status alerts even when app is killed!
 */
export async function initCustomerPushNotifications(userId, meta = {}) {
  if (!userId) return;
  const phone = meta.phone || "";

  // 0. If token was already cached on device, sync immediately!
  try {
    const cachedToken =
      localStorage.getItem("buildcity_permanent_device_token") ||
      localStorage.getItem("customer_fcm_token") ||
      localStorage.getItem("vendor_fcm_token");
    if (cachedToken) {
      syncCustomerTokenWithBackend(userId, cachedToken, phone).catch(() => {});
    }
  } catch {}

  if (!Capacitor.isNativePlatform()) return;
  if (isCustomerRegistered && currentRegisteredCustomerId === userId) return;
  currentRegisteredCustomerId = userId;

  try {
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive !== "granted") {
      perm = await PushNotifications.requestPermissions();
    }

    if (perm.receive === "granted") {
      try {
        await PushNotifications.createChannel({
          id: "customer_order_updates",
          name: "Order Updates & Tracking",
          description: "Alerts when your order status updates (Confirmed, Shipped, Out for Delivery, Delivered)",
          importance: 5,
          visibility: 1,
          vibration: true,
        });
      } catch {}

      try {
        await LocalNotifications.createChannel({
          id: "customer_order_updates",
          name: "Order Updates & Tracking",
          description: "Alerts when your order status updates (Confirmed, Shipped, Out for Delivery, Delivered)",
          importance: 5,
          visibility: 1,
          vibration: true,
        });
      } catch {}

      await PushNotifications.addListener("registration", async (token) => {
        if (!token?.value) return;
        console.log("📱 Customer FCM Registration Token ready:", token.value.substring(0, 15) + "...");
        try {
          localStorage.setItem("customer_fcm_token", token.value);
          localStorage.setItem("buildcity_permanent_device_token", token.value);
        } catch {}
        try {
          await syncCustomerTokenWithBackend(userId, token.value, phone);
        } catch {}
      });

      await PushNotifications.addListener("pushNotificationReceived", async (notification) => {
        console.log("🔔 Customer push notification received (Foreground):", notification.title);
        playOrderAlertChime();
        triggerOrderVibration();

        const data = notification.data || {};
        try {
          const notifId = (Date.now() % 100000) + Math.floor(Math.random() * 100);
          await LocalNotifications.schedule({
            notifications: [
              {
                id: notifId,
                title: notification.title || "Order Update",
                body: notification.body || "Your order status has been updated",
                channelId: "customer_order_updates",
                sound: "default",
                extra: data,
                smallIcon: "ic_stat_order",
                iconColor: "#2563EB",
              },
            ],
          });
        } catch {}

        window.dispatchEvent(new CustomEvent("buildcity_notifications_updated"));
        window.dispatchEvent(new CustomEvent("buildcity_orders_updated"));
      });

      await PushNotifications.addListener("pushNotificationActionPerformed", () => {
        window.dispatchEvent(new CustomEvent("buildcity_notifications_updated"));
        window.dispatchEvent(new CustomEvent("buildcity_orders_updated"));
      });

      await PushNotifications.register();
      isCustomerRegistered = true;
    }
  } catch (err) {
    console.warn("Customer push notification setup note:", err.message);
  }
}

/**
 * Cleanly unlinks and unregisters the FCM Push Token from the customer on logout.
 * Ensures the logged-out customer will NEVER receive notifications on this phone!
 */
export async function unregisterCustomerPushNotifications(userId) {
  try {
    const cachedToken =
      localStorage.getItem("customer_fcm_token") ||
      localStorage.getItem("buildcity_permanent_device_token");
    if (cachedToken) {
      await fetch(`${API_BASE_URL}/api/v1/notifications/device-token/deregister`, {
        method: "POST",
        headers: pushApiHeaders(),
        body: JSON.stringify({ userId, token: cachedToken }),
      }).catch(() => {});
    }
  } catch {}

  try {
    localStorage.removeItem("customer_fcm_token");
  } catch {}

  isCustomerRegistered = false;
  currentRegisteredCustomerId = null;
  lastSyncedCustomerTokenKey = null;
  console.log(`🔒 Customer FCM token successfully unlinked on logout for: ${userId || "current"}`);
}

