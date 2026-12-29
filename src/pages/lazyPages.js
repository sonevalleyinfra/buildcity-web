import { createElement, lazy, useState } from "react";

// Pages a visitor doesn't need at first, each in a file of its own that is loaded when the page is opened.
const RELOADED_AT = "buildcity_reloaded_at";

// Whether the site itself answers: a page that couldn't be fetched is then missing, not out of reach
async function isReachable() {
  const giveUp = new Promise((resolve) => { setTimeout(resolve, 4000, false); });
  const answer = fetch(`/robots.txt?${Date.now()}`, { method: "HEAD", cache: "no-store" }).then((r) => r.ok, () => false);
  return Promise.race([answer, giveUp]);
}

// After a new release, a tab that was open before asks for files that no longer exist. Loading the page afresh, once,
// brings the new version. Without a connection that would only lose the page, so the error is shown instead.
async function freshStart(error) {
  const last = Number(sessionStorage.getItem(RELOADED_AT)) || 0;
  if (Date.now() - last < 60_000 || !(await isReachable())) throw Object.assign(error, { pageNotLoaded: true });
  sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  window.location.reload();
  return new Promise(() => {}); // nothing more to show: the page is on its way out
}

// A lazy page that couldn't be loaded stays failed until it is asked for again
const failed = new Set();
export function askAgain() {
  failed.forEach((ask) => ask());
  failed.clear();
}

const shopPages = [];
function page(load, { shop = false } = {}) {
  let ready = null; // the page itself once its file is here, so that it opens without a pause
  const fetchPage = () => load().then((file) => { ready = file.default; return file; });
  if (shop) shopPages.push(fetchPage);

  let waiting;
  const ask = () => {
    waiting = lazy(() => fetchPage().catch(freshStart).catch((error) => { failed.add(ask); throw error; }));
  };
  ask();

  return function Page(props) {
    const [view] = useState(() => ready || waiting);
    return createElement(view, props);
  };
}

export const TmtMart = page(() => import("./public/TmtMart"), { shop: true });
export const Rates = page(() => import("./public/Rates"), { shop: true });
export const Calculator = page(() => import("./public/Calculator"), { shop: true });
export const Ask = page(() => import("./public/Ask"), { shop: true });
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
