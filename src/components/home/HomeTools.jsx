import { Link } from "react-router-dom";
import { ChatIcon, ChevronRightIcon } from "../ui/Icons";
import { useStorefront } from "../../context/AdminContext";

// Drawn like the service icons (data/serviceIcons.jsx): 24px grid, one brand-coloured detail
const Drawing = ({ children }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="h-7 w-7" aria-hidden="true" focusable="false">{children}</svg>
);
const RateBoard = () => (
  <Drawing>
    <path d="m8 7 4-3.8L16 7" />
    <rect x="3.5" y="7" width="17" height="13.8" rx="2" />
    <path d="M7 11h4.5M7 14h4.5M7 17h4.5" />
    <path className="text-brand-600" stroke="currentColor" d="M14.8 11H17M14.8 14H17M14.8 17H17" />
  </Drawing>
);
const HousePrice = () => (
  <Drawing>
    <path d="M3 11.2 12 4l9 7.2" />
    <path d="M5.5 9.4V20h13V9.4" />
    <path className="text-brand-600" stroke="currentColor" d="M9.6 10.8h4.8M9.6 13h4.8M9.6 10.8c3.2 0 3.2 4.4 0 4.4l3.2 2.6" />
  </Drawing>
);

/** The buttons to the pages customers come back for: today's rates, what a house costs, and the assistant while it is on */
export default function HomeTools() {
  const { assistantOpen } = useStorefront();
  return (
    <nav aria-label="Rates and calculator" className={`grid grid-cols-2 gap-2.5 sm:gap-4 ${assistantOpen ? "lg:grid-cols-3" : ""}`}>
      <Tool to="/rates" icon={<RateBoard />} title="Aaj ka rate" text={<>Today's prices<span className="max-sm:hidden"> of cement, steel, sand and paint</span></>} />
      {/* On a phone the title takes both lines */}
      <Tool to="/calculator" icon={<HousePrice />} title="Home price calculator" text={<span className="max-sm:hidden">What your house will cost</span>} />
      {assistantOpen && <Tool to="/ask" icon={<ChatIcon className="h-6 w-6" />} title="Send your list" text="A photo or a few words" className="max-lg:col-span-2" />}
    </nav>
  );
}

function Tool({ to, icon, title, text, className = "" }) {
  return (
    <Link
      to={to}
      className={`group flex min-w-0 select-none items-center gap-2 rounded-2xl bg-brand-50 p-2.5 ring-1 ring-brand-200 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-14px_rgba(154,52,18,0.45)] hover:ring-brand-300 active:scale-[0.98] min-[380px]:gap-2.5 min-[380px]:p-3 sm:gap-4 sm:p-4 ${className}`}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-navy-900 ring-1 ring-brand-100 min-[380px]:h-11 min-[380px]:w-11 sm:h-14 sm:w-14">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-[1.2] tracking-tight text-navy-950 min-[360px]:text-[15px] sm:text-lg">{title}</span>
        <span className="mt-0.5 block text-xs leading-tight text-slate-600 sm:text-sm">{text}</span>
      </span>
      <ChevronRightIcon className="hidden h-5 w-5 shrink-0 text-brand-700 transition-transform duration-200 group-hover:translate-x-0.5 sm:block" />
    </Link>
  );
}
