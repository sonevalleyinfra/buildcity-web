import { Suspense, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import ErrorBoundary from "./ErrorBoundary";
import Navbar from "./Navbar";
import EmptyState from "./ui/EmptyState";
import { AlertIcon } from "./ui/Icons";
import MobileHeader from "./ui/MobileHeader";
import { isVendorApp } from "../config/appMode";
import { askAgain } from "../pages/lazyPages";

// The shop's header stays over a page that isn't there: the visitor can go back, or on to another page
function Stage({ children }) {
  const { pathname } = useLocation();
  if (isVendorApp || /^\/(vendor|admin|dr|login|register)(\/|$)/.test(pathname)) return children;
  return (
    <div className="min-h-screen bg-white">
      <div className="hidden lg:block"><Navbar /></div>
      <MobileHeader title="" titleAs="p" showBell={false} />
      {children}
    </div>
  );
}

// While a page's own file is on its way: seen only on a first visit with a slow connection
function PageLoading() {
  return (
    <Stage>
      <div role="status" aria-label="Loading" className="bc-fade-in flex min-h-[70vh] items-center justify-center [animation-delay:200ms]">
        <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-cement-200 border-t-brand-600 motion-reduce:animate-pulse" />
      </div>
    </Stage>
  );
}

function PageProblem({ error, onRetry }) {
  const { pageNotLoaded } = error || {};
  // Coming back to this page later loads it anew
  useEffect(() => askAgain, []);
  return (
    <Stage>
      <div role="alert" className="flex min-h-[70vh] flex-col items-center justify-center">
        <EmptyState
          icon={AlertIcon} className="!pb-0"
          title={pageNotLoaded ? "This page didn't load" : "This page can't be shown"}
          description={pageNotLoaded ? "Check your internet connection, then try again." : "Something went wrong on our side. Loading it again often helps."}
          actionLabel={pageNotLoaded ? "Try again" : "Reload page"} onAction={pageNotLoaded ? onRetry : () => window.location.reload()}
        >
          {/* The technical reason helps a developer, never a customer */}
          {import.meta.env.DEV && error?.message && <p className="mt-4 max-w-md overflow-x-auto rounded-xl bg-cement-100 p-3 text-left font-mono text-xs">{error.message}</p>}
        </EmptyState>
        <Link to="/" className="mt-2 inline-flex min-h-11 items-center px-4 text-[15px] font-semibold text-brand-700 hover:text-brand-600">Go to home</Link>
      </div>
    </Stage>
  );
}

/**
 * Around the pages. Each address gets a frame of its own: a tap shows at once that the next page is coming, and a page
 * that can't be loaded or breaks doesn't take the menu with it, nor the page one goes back to.
 */
export default function PageFrame({ children }) {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary key={pathname} fallback={(error, retry) => <PageProblem error={error} onRetry={() => { askAgain(); retry(); }} />}>
      <Suspense fallback={<PageLoading />}>{children}</Suspense>
    </ErrorBoundary>
  );
}
