import { lazy } from "react";

// Pages a visitor doesn't need at first, each in a file of its own that is loaded when the page is opened.
const RELOADED_AT = "buildcity_reloaded_at";

// After a new release, a tab that was open before asks for files that no longer exist. Loading the page afresh, once,
// brings the new version. Without a connection that would only lose the page, so the error is shown instead.
function freshStart(error) {
  const last = Number(sessionStorage.getItem(RELOADED_AT)) || 0;
  if (!navigator.onLine || Date.now() - last < 60_000) throw error;
  sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  window.location.reload();
  return new Promise(() => {}); // nothing more to show: the page is on its way out
}

const shopPages = [];
function page(load, { shop = false } = {}) {
  if (shop) shopPages.push(load);
  return lazy(() => load().catch(freshStart));
}

export const TmtMart = page(() => import("./public/TmtMart"), { shop: true });
export const Calculator = page(() => import("./public/Calculator"), { shop: true });
export const Checkout = page(() => import("./customer/Checkout"), { shop: true });
export const Orders = page(() => import("./customer/Orders"), { shop: true });
export const OrderDetail = page(() => import("./customer/OrderDetail"), { shop: true });
export const Profile = page(() => import("./customer/Profile"), { shop: true });
export const Addresses = page(() => import("./customer/Addresses"), { shop: true });
export const ServicesHub = page(() => import("./public/ServicesHub"), { shop: true });
export const ServiceBooking = page(() => import("./public/ServiceBooking"), { shop: true });

export const Login = page(() => import("./auth/Login"));
export const LegalPolicyPage = page(() => import("./public/LegalPolicyPage"));
export const PartnerLogin = page(() => import("./auth/PartnerLogin"));
export const VendorDashboard = page(() => import("./vendor/VendorDashboard"));
export const AdminDashboard = page(() => import("./admin/AdminDashboard"));
export const DrDashboard = page(() => import("./dr/DrDashboard"));

/** Fetches the other shop pages while the visitor looks at the first one, so they open at once. Not when saving data. */
export function loadShopPagesAhead() {
  if (navigator.connection?.saveData) return;
  shopPages.forEach((load) => load().catch(() => {}));
}
