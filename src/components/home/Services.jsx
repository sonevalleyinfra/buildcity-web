import { Link } from "react-router-dom";
import SectionTitle from "./SectionTitle";
import { constructionServices } from "../../data/servicesData";
import { renderServiceLogo } from "../../data/serviceIcons";

/** People to do the work: each opens its service page */
export default function Services() {
  return (
    <section className="space-y-3">
      <SectionTitle title="Construction services" to="/services" />
      <div className="-mx-4 flex gap-3 overflow-x-auto px-4 py-px pb-1 no-scrollbar sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-8 lg:overflow-visible lg:px-0">
        {constructionServices.map((s) => (
          <Link
            key={s.id}
            to={`/services/${s.id}`}
            className="flex w-[118px] shrink-0 select-none flex-col items-center overflow-hidden rounded-2xl bg-white p-2 pb-3 text-center ring-1 ring-slate-200/80 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-14px_rgba(15,23,42,0.35)] hover:ring-slate-300 active:scale-[0.97] sm:w-32 lg:w-auto lg:shrink"
          >
            <span className="flex h-20 w-full items-center justify-center overflow-hidden rounded-xl bg-slate-50/90 p-1.5 sm:h-24">{renderServiceLogo(s.id, "h-full w-full")}</span>
            <span className="mt-2.5 text-xs font-semibold leading-tight text-navy-950 sm:text-[13px]">{s.shortName || s.name}</span>
            <span className="mt-0.5 text-[11px] leading-tight text-slate-500">{s.subtitle}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
