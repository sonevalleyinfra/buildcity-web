// What the browser keeps about the person who is logged in: orders, addresses, wallet, notifications and, on a partner's
// computer, the lists of customers, shops and reps. It goes when they log out, so the next person at this screen can't
// read it. The cart, the district and the catalogue stay.
const PERSONAL = [
  "buildcity_orders",
  "buildcity_vendor_orders_",
  "buildcity_last_vendor_orders",
  "buildcity_addresses",
  "buildcity_wallet_",
  "buildcity_notifs_",
  "buildcity_order_notifs_",
  "buildcity_pending_highlight_",
  "buildcity_admin_users",
  "buildcity_admin_orders",
  "buildcity_admin_drs",
  "buildcity_admin_vendors",
  "vendor_fcm_token",
  "customer_fcm_token",
];

export function forgetPerson(store = globalThis.localStorage) {
  try {
    const keys = Array.from({ length: store.length }, (_, i) => store.key(i));
    keys.filter((key) => key && PERSONAL.some((start) => key.startsWith(start))).forEach((key) => store.removeItem(key));
  } catch {}
}
