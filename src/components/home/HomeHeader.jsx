import { Link } from "react-router-dom";
import Logo from "../Logo";
import NotificationPanel from "../NotificationPanel";
import RegionPicker from "../RegionPicker";
import { LoginLink } from "../auth/LoginLink";
import { useHelp } from "../help/useHelp";
import { ChevronDownIcon, HeadsetIcon, PinIcon, SearchIcon } from "../ui/Icons";
import { useAuth } from "../../context/AuthContext";

/** The home page's header on phones and tablets. The search bar says where it searches and opens the Search page. */
export default function HomeHeader() {
  const { user } = useAuth();
  const openHelp = useHelp();
  return (
    <header data-storefront className="sticky top-0 z-30 border-b border-cement-200 bg-white/95 backdrop-blur-md lg:hidden">
      <div className="flex h-12 items-center justify-between gap-3 px-4 pt-1 sm:px-6">
        <Link to="/" aria-label="BuildCity home" className="flex h-10 items-center rounded-lg">
          <Logo size="sm" hideSubtitle />
        </Link>
        <div className="flex items-center">
          {!user && (
            <LoginLink className="mr-1 inline-flex h-9 items-center rounded-xl bg-navy-950 px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-navy-900 active:scale-[0.98]">
              Log in
            </LoginLink>
          )}
          <button type="button" onClick={openHelp} aria-label="Help" className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-navy-900 transition-colors hover:bg-cement-100">
            <HeadsetIcon className="h-[22px] w-[22px]" />
          </button>
          <NotificationPanel className="relative -mr-2 flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-navy-900 transition-colors hover:bg-cement-100" />
        </div>
      </div>
      <div className="px-4 pb-3 pt-1 sm:px-6">
        <div className="flex h-11 items-stretch rounded-xl bg-cement-100">
          <RegionPicker
            className="flex max-w-[45%] cursor-pointer rounded-l-xl"
            trigger={(r, canChoose) => (
              <span className="flex min-w-0 items-center gap-1 pl-3 pr-2.5 text-sm font-semibold text-navy-950">
                <PinIcon className="h-4 w-4 shrink-0 text-brand-600" />
                <span className="truncate">{r?.name || "Varanasi"}</span>
                {canChoose && <ChevronDownIcon className="h-3.5 w-3.5 shrink-0 text-slate-500" strokeWidth={2.2} />}
              </span>
            )}
          />
          <span aria-hidden="true" className="my-2.5 w-px shrink-0 bg-slate-300" />
          <Link to="/search" aria-label="Search materials" className="flex min-w-0 flex-1 items-center gap-2 rounded-r-xl px-3 text-sm text-slate-600">
            <SearchIcon className="h-[18px] w-[18px] shrink-0" />
            <span className="truncate">Search cement, TMT, brands</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
