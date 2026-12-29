import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import Logo from "./Logo";
import RegionPicker from "./RegionPicker";
import { useAdmin } from "../context/AdminContext";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useHelp } from "./help/useHelp";
import NotificationPanel from "./NotificationPanel";
import useSearchText from "./ui/useSearchText";
import { LoginLink, useLoginFirst } from "./auth/LoginLink";
import { realName } from "../utils/customerName";
import { loginPathFor } from "../utils/loginPath";
import { Capacitor } from "@capacitor/core";
import {
  CartIcon,
  ChevronDownIcon,
  HeadsetIcon,
  LogOutIcon,
  PinIcon,
  SearchIcon,
  CloseIcon,
  UserIcon,
} from "./ui/Icons";

const ICON_BUTTON = "relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-navy-900 transition-colors hover:bg-cement-100";

// Desktop storefront header. Phones/tablets use the page's own header (MobileHeader or the Home header).
export default function Navbar() {
  const { user, logout } = useAuth();
  const { count } = useCart();
  const { assistantOpen } = useAdmin();
  const loginFirst = useLoginFirst();
  const openHelp = useHelp();
  const { pathname } = useLocation();
  const isLanding = pathname === "/";
  const navigate = useNavigate();
  // On the Search page the results follow what is typed; elsewhere the box searches when submitted
  const [query, setQuery] = useSearchText(pathname === "/search");
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 8);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleLogout = () => {
    logout();
    navigate(loginPathFor(user));
  };

  const handleSearch = (e) => {
    e.preventDefault();
    const q = query.trim();
    // Already on Search: the results are showing, so Enter must not add a second step for Back
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : "/search", { replace: pathname === "/search" });
  };

  const navLinkClass = ({ isActive }) =>
    `relative py-2 text-sm font-medium transition-colors ${
      isActive ? "text-navy-950 after:absolute after:inset-x-0 after:-bottom-[13px] after:h-0.5 after:rounded-full after:bg-brand-500" : "text-slate-600 hover:text-navy-950"
    }`;

  return (
    <header
      data-storefront
      className={`sticky top-0 z-30 bg-white/95 backdrop-blur-md transition-shadow duration-200 ${
        isScrolled ? "shadow-[0_1px_0_rgba(15,23,42,0.06),0_8px_24px_-12px_rgba(15,23,42,0.12)]" : "shadow-[0_1px_0_rgba(15,23,42,0.08)]"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6 xl:gap-4">
        <Link to="/" aria-label="BuildCity home" className="shrink-0 rounded-lg">
          <Logo size="sm" />
        </Link>

        <RegionPicker
          trigger={(region, canChoose) => (
            <span className={`hidden h-10 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-left transition-colors sm:flex ${canChoose ? "hover:bg-slate-100" : ""}`}>
              <PinIcon className="h-4 w-4 text-brand-600" />
              <span className="flex flex-col leading-tight">
                <span className="text-[11px] text-slate-500">Deliver to</span>
                <span className="max-w-[120px] truncate text-sm font-semibold text-navy-950">{region.name}</span>
              </span>
              {canChoose && <ChevronDownIcon className="h-4 w-4 text-slate-400" />}
            </span>
          )}
        />

        <form onSubmit={handleSearch} className="min-w-0 flex-1" role="search">
          <label className="group flex h-10 items-center gap-2.5 rounded-xl border border-transparent bg-cement-100 px-3.5 transition-[border-color,background-color,box-shadow] duration-150 focus-within:border-brand-500 focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(234,88,12,0.10)] hover:bg-cement-200/70">
            <SearchIcon className="h-[18px] w-[18px] shrink-0 text-slate-500 group-focus-within:text-brand-600" />
            <span className="sr-only">Search</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              type="search"
              placeholder="Search cement, TMT…"
              className="h-full w-full min-w-0 text-ellipsis bg-transparent text-sm text-navy-950 outline-none placeholder:text-slate-600 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200/70 hover:text-slate-600"
              >
                <CloseIcon className="h-3.5 w-3.5" strokeWidth={2.2} />
              </button>
            )}
          </label>
        </form>

        <nav className="hidden shrink-0 items-center gap-5 lg:flex" aria-label="Main">
          <NavLink to="/categories" className={navLinkClass}>
            Categories
          </NavLink>
          {/* The landing page has these as big buttons; the search box needs the room */}
          {!isLanding && (
            <>
              <NavLink to="/rates" className={(link) => `${navLinkClass(link)} hidden xl:block`}>
                Rates
              </NavLink>
              <NavLink to="/calculator" className={(link) => `${navLinkClass(link)} hidden xl:block`}>
                Calculator
              </NavLink>
              {assistantOpen && (
                <NavLink to="/ask" className={navLinkClass}>
                  Ask
                </NavLink>
              )}
            </>
          )}
          {user && (
            <NavLink to="/orders" onClick={loginFirst("/orders")} className={navLinkClass}>
              Orders
            </NavLink>
          )}
        </nav>

        <div className="flex shrink-0 items-center gap-1">
          {/* The landing page has a round help button of its own */}
          {!isLanding && (
            <button type="button" onClick={openHelp} aria-label="Help" title="Help" className={ICON_BUTTON}>
              <HeadsetIcon className="h-[22px] w-[22px]" />
            </button>
          )}
          <NotificationPanel className={ICON_BUTTON} />
          <Link
            to="/cart"
            aria-label={count > 0 ? `Cart, ${count} items` : "Cart"}
            className={ICON_BUTTON}
          >
            <CartIcon className="h-[22px] w-[22px]" />
            {count > 0 && (
              <span className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand-600 px-1 text-[11px] font-semibold leading-none text-white ring-2 ring-white tabular-nums">
                {count > 99 ? "99+" : count}
              </span>
            )}
          </Link>

          {user ? (
            <AccountMenu user={user} onLogout={handleLogout} />
          ) : (
            <div className="ml-2 hidden items-center gap-1 lg:flex">
              <LoginLink className="inline-flex h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700 active:scale-[0.98]">
                Log in
              </LoginLink>
              {/* On other pages it is in the footer and on the login page */}
              {isLanding && !Capacitor.isNativePlatform() && (
                <Link
                  to="/vendor/login"
                  className="hidden h-10 items-center rounded-xl px-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-navy-950 xl:inline-flex"
                >
                  For partners
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

// Only the first letter of the name: the room is for the search box. On narrow screens Logout is on the profile page.
function AccountMenu({ user, onLogout }) {
  const name = realName(user.name);
  return (
    <div className="ml-1 hidden items-center gap-0.5 lg:flex">
      <Link to="/profile" title={name || "My account"} aria-label={`Profile and wallet, ${name || "My account"}`} className={ICON_BUTTON}>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700 ring-1 ring-brand-100">
          {name ? name[0].toUpperCase() : <UserIcon className="h-[18px] w-[18px]" />}
        </span>
      </Link>
      <button
        type="button"
        onClick={onLogout}
        aria-label="Logout"
        title="Log out"
        className="hidden h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 xl:flex"
      >
        <LogOutIcon className="h-[18px] w-[18px]" />
      </button>
    </div>
  );
}
