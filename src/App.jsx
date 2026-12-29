import { useEffect, useRef } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate, useNavigationType } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { CartProvider, useCart } from "./context/CartContext";
import { OrderProvider } from "./context/OrderContext";
import { AddressProvider } from "./context/AddressContext";
import { RegionProvider } from "./context/RegionContext";
import { NotificationProvider } from "./context/NotificationContext";
import { AdminProvider } from "./context/AdminContext";
import ProtectedRoute from "./routes/ProtectedRoute";
import { App as CapApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

import Home from "./pages/public/Home";
import Categories from "./pages/public/Categories";
import ProductDetail from "./pages/public/ProductDetail";
import SearchResults from "./pages/public/SearchResults";
import Mart from "./pages/public/Mart";
import Cart from "./pages/customer/Cart";
import {
  Addresses,
  AdminDashboard,
  Ask,
  Calculator,
  Checkout,
  DrDashboard,
  LegalPolicyPage,
  loadShopPagesAhead,
  Login,
  OrderDetail,
  Orders,
  PartnerLogin,
  Profile,
  Rates,
  ServiceBooking,
  ServicesHub,
  VendorDashboard,
} from "./pages/lazyPages";

import BottomNav from "./components/BottomNav";
import LoginSheet from "./components/auth/LoginSheet";
import HelpProvider from "./components/help/HelpProvider";
import { isVendorApp } from "./config/appMode";

function NativeBackButtonHandler() {
  const navigate = useNavigate();
  const location = useLocation();
  const pathnameRef = useRef(location.pathname);
  const navigateRef = useRef(navigate);

  pathnameRef.current = location.pathname;
  navigateRef.current = navigate;

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let cancelled = false;
    let sub = null;

    CapApp.addListener("backButton", ({ canGoBack }) => {
      // 0. If any modal (e.g. Image Zoom) is open, close modal first
      if (typeof window.__buildcity_modal_back_handler === "function") {
        const handled = window.__buildcity_modal_back_handler();
        if (handled) return;
      }
      // 1. If Vendor Dashboard has an open modal or tab history, let it handle back press first!
      if (typeof window.__buildcity_vendor_back_handler === "function") {
        const handled = window.__buildcity_vendor_back_handler();
        if (handled) return;
      }

      const currentPath = pathnameRef.current;
      const exitRoutes = ["/", "/login", "/vendor/login", "/admin/login", "/vendor/dashboard"];
      const isPartnerForm = new URLSearchParams(window.location.search).has("view"); // sign-up or new password, one step after the sign-in
      if (exitRoutes.includes(currentPath) && !isPartnerForm) {
        CapApp.exitApp();
      } else if (canGoBack || window.history.length > 1) {
        navigateRef.current(-1);
      } else {
        navigateRef.current(isVendorApp ? "/vendor/dashboard" : "/", { replace: true });
      }
    }).then((s) => {
      if (cancelled) {
        s.remove();
      } else {
        sub = s;
      }
    });

    return () => {
      cancelled = true;
      if (sub) sub.remove();
    };
  }, []);

  return null;
}

import SplashScreen from "./components/SplashScreen";

function VendorRoot() {
  const { user, loading } = useAuth();
  if (loading) {
    return Capacitor.isNativePlatform() ? <SplashScreen minDuration={800} /> : null;
  }

  const role = (user?.role || "").toLowerCase();
  if (role === "vendor" || user?.vendorInfo || user?.vendorId) {
    return <Navigate to="/vendor/dashboard" replace />;
  }

  return <Navigate to="/vendor/login" replace />;
}

// /vendor/login is where the BuildCity Partner app opens: partners who are already signed in go straight
// to their dashboard, everyone else gets the partner (password) login. /admin/login is the same for admins.
function VendorLoginRoute({ admin = false }) {
  const { user, loading } = useAuth();
  if (loading) {
    return Capacitor.isNativePlatform() ? <SplashScreen minDuration={800} /> : null;
  }
  // Native Customer app should never expose or open vendor/partner login
  if (Capacitor.isNativePlatform() && !isVendorApp) {
    return <Navigate to="/login" replace />;
  }
  const role = (user?.role || "").toLowerCase();
  if (role === "admin") return <Navigate to="/admin/dashboard" replace />;
  if (role === "dr") return <Navigate to="/dr/dashboard" replace />;
  if (role === "vendor" || user?.vendorInfo || user?.vendorId) return <Navigate to="/vendor/dashboard" replace />;
  return <PartnerLogin key={admin ? "admin" : "partner"} admin={admin} />;
}

function CatchAll() {
  const { user, loading } = useAuth();
  if (loading) return null;
  const role = (user?.role || "").toLowerCase();
  const target =
    role === "admin"
      ? "/admin/dashboard"
      : role === "dr"
      ? "/dr/dashboard"
      : role === "vendor" || user?.vendorInfo || user?.vendorId
      ? "/vendor/dashboard"
      : isVendorApp
      ? "/vendor/login"
      : "/";
  return <Navigate to={target} replace />;
}

// Keeps the first-visit delivery-location picker off the partner login and the vendor / admin / DR dashboards.
function StorefrontLocationModal() {
  const { pathname } = useLocation();
  if (pathname.startsWith("/vendor") || pathname.startsWith("/admin") || pathname.startsWith("/dr")) return null;
  return <FirstTimeLocationModal />;
}

function ScrollToTop() {
  const { pathname, state } = useLocation();
  const navType = useNavigationType();
  const sheetOpen = Boolean(state?.loginSheet);

  const lastPath = useRef(null);

  useEffect(() => {
    const samePage = lastPath.current === pathname;
    lastPath.current = pathname;
    // Only scroll to top on forward navigation ("PUSH"), never on back ("POP").
    // A page that rewrites its own address (a filter kept in the query, "REPLACE") stays where it is.
    // The login sheet opens over the page, which stays where it is behind it.
    if (navType === "POP" || sheetOpen || (navType === "REPLACE" && samePage)) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, navType, sheetOpen]);

  return null;
}

function StorefrontMobileNav() {
  const { pathname } = useLocation();
  const { count } = useCart();
  const isDashboardOrAuth =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/vendor") ||
    pathname.startsWith("/dr") ||
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/checkout";
  // A product page keeps its price and buttons there instead, the assistant its writing box
  const hasOwnBar = pathname.startsWith("/product/") || pathname === "/ask";

  if (isDashboardOrAuth || hasOwnBar || isVendorApp) return null;

  // On a phone, a cart with something in it keeps its total and checkout button there
  return <BottomNav className={pathname === "/cart" && count > 0 ? "max-md:hidden" : ""} />;
}

import { AlertProvider } from "./context/AlertContext";
import ErrorBoundary from "./components/ErrorBoundary";
import PageFrame from "./components/PageFrame";

import FirstTimeLocationModal from "./components/FirstTimeLocationModal";
import FloatingCartBar from "./components/FloatingCartBar";
import { preRegisterDeviceTokenOnBoot } from "./utils/pushNotifications";

export default function App() {
  useEffect(() => {
    if (isVendorApp) {
      preRegisterDeviceTokenOnBoot().catch(() => {});
      return undefined;
    }
    if (/^\/(vendor|admin|dr)(\/|$)/.test(window.location.pathname)) return undefined;
    const timer = setTimeout(loadShopPagesAhead, 4000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <ErrorBoundary>
      {Capacitor.isNativePlatform() && <SplashScreen minDuration={1200} />}
      <AlertProvider>
        <AuthProvider>
          <RegionProvider>
            <CartProvider>
              <OrderProvider>
                <AddressProvider>
                  <NotificationProvider>
                    <AdminProvider>
                      <BrowserRouter>
                        <HelpProvider>
                        <ScrollToTop />
                        <NativeBackButtonHandler />
                        {!isVendorApp && <StorefrontLocationModal />}
                        <StorefrontMobileNav />
                        {!isVendorApp && <FloatingCartBar />}
                        {!isVendorApp && <LoginSheet />}
                        <PageFrame>
                        <Routes>
                  <Route path="/login" element={<Login />} />
                  {/* Vendor (partner) password login on the web */}
                  <Route path="/vendor/login" element={<VendorLoginRoute />} />
                  <Route path="/admin/login" element={<VendorLoginRoute admin />} />
                  {/* Signing up is the same as logging in; the address stays for old links */}
                  <Route path="/register" element={<Login />} />

                  {/* Public Storefront or Dedicated Vendor Root */}
                  <Route path="/" element={isVendorApp ? <VendorRoot /> : <Home />} />
                  <Route path="/category/:slug" element={isVendorApp ? <VendorRoot /> : <Navigate to="/categories" replace />} />
                  <Route path="/categories" element={isVendorApp ? <VendorRoot /> : <Categories />} />
                  <Route path="/product/:id" element={isVendorApp ? <VendorRoot /> : <ProductDetail />} />
                  <Route path="/search" element={isVendorApp ? <VendorRoot /> : <SearchResults />} />
                  <Route path="/mart/:slug" element={isVendorApp ? <VendorRoot /> : <Mart />} />
                  <Route path="/rates" element={isVendorApp ? <VendorRoot /> : <Rates />} />
                  <Route path="/calculator" element={isVendorApp ? <VendorRoot /> : <Calculator />} />
                  <Route path="/ask" element={isVendorApp ? <VendorRoot /> : <Ask />} />
                  <Route path="/cart" element={isVendorApp ? <VendorRoot /> : <Cart />} />
                  <Route path="/services" element={isVendorApp ? <VendorRoot /> : <ServicesHub />} />
                  <Route path="/services/book" element={isVendorApp ? <VendorRoot /> : <ServiceBooking />} />
                  <Route path="/services/:serviceId" element={isVendorApp ? <VendorRoot /> : <ServiceBooking />} />

                  {/* Public Legal & Compliance Routes (Play Store & Statutory Compliant) */}
                  <Route path="/privacy" element={<LegalPolicyPage defaultPolicyId="privacy" />} />
                  <Route path="/privacy-policy" element={<LegalPolicyPage defaultPolicyId="privacy" />} />
                  <Route path="/terms" element={<LegalPolicyPage defaultPolicyId="terms" />} />
                  <Route path="/terms-and-conditions" element={<LegalPolicyPage defaultPolicyId="terms" />} />
                  <Route path="/refund" element={<LegalPolicyPage defaultPolicyId="refund" />} />
                  <Route path="/refund-policy" element={<LegalPolicyPage defaultPolicyId="refund" />} />
                  <Route path="/return-and-refund-policy" element={<LegalPolicyPage defaultPolicyId="refund" />} />
                  <Route path="/shipping" element={<LegalPolicyPage defaultPolicyId="shipping" />} />
                  <Route path="/shipping-policy" element={<LegalPolicyPage defaultPolicyId="shipping" />} />
                  <Route path="/shipping-and-delivery-policy" element={<LegalPolicyPage defaultPolicyId="shipping" />} />
                  <Route path="/policy/:policy" element={<LegalPolicyPage />} />

                  {/* Protected Customer Routes (Login Required) */}
                  <Route
                    path="/checkout"
                    element={
                      <ProtectedRoute role="customer">
                        <Checkout />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/orders"
                    element={
                      <ProtectedRoute role="customer">
                        <Orders />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/orders/:id"
                    element={
                      <ProtectedRoute role="customer">
                        <OrderDetail />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/profile"
                    element={
                      <ProtectedRoute role="customer">
                        <Profile />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/addresses"
                    element={
                      <ProtectedRoute role="customer">
                        <Addresses />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/vendor/dashboard"
                    element={
                      <ProtectedRoute role="vendor">
                        <VendorDashboard />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/dashboard"
                    element={
                      <ProtectedRoute role="admin">
                        <AdminDashboard />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/dr/dashboard"
                    element={
                      <ProtectedRoute role="dr">
                        <DrDashboard />
                      </ProtectedRoute>
                    }
                  />

                  <Route path="*" element={<CatchAll />} />
                </Routes>
                        </PageFrame>
                        </HelpProvider>
              </BrowserRouter>
              </AdminProvider>
              </NotificationProvider>
              </AddressProvider>
            </OrderProvider>
          </CartProvider>
        </RegionProvider>
      </AuthProvider>
    </AlertProvider>
    </ErrorBoundary>
  );
}