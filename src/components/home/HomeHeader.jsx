import { Link } from "react-router-dom";
import Logo from "../Logo";
import NotificationPanel from "../NotificationPanel";
import RegionPicker from "../RegionPicker";
import { LoginLink } from "../auth/LoginLink";
import { ChevronDownIcon, PinIcon, SearchIcon } from "../ui/Icons";
import { useAuth } from "../../context/AuthContext";

/** The landing page's header on phones and tablets. What looks like the search box opens the Search page. */
export default function HomeHeader() {
  const { user } = useAuth();
  return (
    <header data-storefront className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md lg:hidden">
      <div className="flex items-center justify-between gap-2 px-4 pb-1.5 pt-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-1.5">
          <Link to="/" aria-label="BuildCity home" className="flex h-10 shrink-0 items-center rounded-lg">
            <Logo size="sm" hideSubtitle />
          </Link>
          <span aria-hidden="true" className="h-4 w-px shrink-0 bg-slate-200" />
          <RegionPicker
            className="flex min-w-0 cursor-pointer rounded-lg"
            trigger={(r, canChoose) => (
              <span className={`flex h-10 min-w-0 items-center gap-1 rounded-lg min-[350px]:px-1.5 ${canChoose ? "transition-colors hover:bg-slate-100" : ""}`}>
                {/* On the smallest phones the name needs its room */}
                <PinIcon className="h-4 w-4 shrink-0 text-brand-600 max-[349px]:hidden" />
                <span className="truncate text-[13px] font-semibold text-navy-950">{r?.name || "Varanasi"}</span>
                {canChoose && <ChevronDownIcon className="h-3.5 w-3.5 shrink-0 text-slate-500" strokeWidth={2.2} />}
              </span>
            )}
          />
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {!user && (
            <LoginLink className="inline-flex h-9 items-center rounded-xl bg-navy-950 px-3 text-[13px] font-semibold text-white transition-transform active:scale-[0.97]">Log in</LoginLink>
          )}
          <NotificationPanel className="relative -mr-2 flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-navy-900 transition-colors hover:bg-slate-100" />
        </div>
      </div>
      <div className="px-4 pb-3 sm:px-6">
        <Link to="/search" className="flex h-11 items-center gap-2.5 rounded-xl bg-slate-100 px-3.5 text-sm text-slate-600">
          <SearchIcon className="h-[18px] w-[18px] shrink-0" />
          <span className="truncate">Search cement, TMT, brands…</span>
        </Link>
      </div>
    </header>
  );
}
