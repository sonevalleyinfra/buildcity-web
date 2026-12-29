import { Link } from "react-router-dom";
import { ChevronRightIcon } from "../ui/Icons";

/** The title row of a section on the landing page: the title, a badge if there is one, and "See all" */
export default function SectionTitle({ title, badge, to }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <h2 className="truncate text-base font-semibold tracking-tight text-navy-950 sm:text-lg">{title}</h2>
        {badge}
      </div>
      <Link to={to} className="group -my-1.5 inline-flex h-10 shrink-0 items-center gap-0.5 rounded-lg text-sm font-medium text-brand-700 transition-colors hover:text-brand-600">
        See all<span className="sr-only">: {title}</span>
        <ChevronRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
      </Link>
    </div>
  );
}
