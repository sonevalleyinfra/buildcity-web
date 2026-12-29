import { Link } from "react-router-dom";
import { ChevronRightIcon } from "./Icons";

/** One quiet row that leads somewhere useful: a drawing, what it is, and what one gets there */
export default function RowLink({ to, icon, title, children, testId, className = "" }) {
  return (
    <Link
      to={to}
      data-testid={testId}
      className={`group flex min-h-16 items-center gap-3.5 rounded-2xl bg-cement-100 px-4 py-3 transition-colors hover:bg-cement-200 ${className}`}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center text-navy-950">{icon}</span>
      <span className="min-w-0 flex-1 text-sm leading-snug text-slate-600 tabular-nums">
        <span className="block text-[15px] font-semibold text-navy-950">{title}</span>
        {children}
      </span>
      <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 group-hover:translate-x-0.5" />
    </Link>
  );
}
