import { Link } from "react-router-dom";
import SectionHeader from "../ui/SectionHeader";
import { constructionServices } from "../../data/servicesData";
import { renderServiceLogo } from "../../data/serviceIcons";

/** People to do the work: each opens its service page */
export default function Services() {
  return (
    <section className="space-y-3.5">
      <SectionHeader title="Construction services" linkTo="/services" />
      <ul className="-mx-4 flex gap-2.5 overflow-x-auto px-4 no-scrollbar sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-3 lg:px-0">
        {constructionServices.map((s) => (
          <li key={s.id} className="shrink-0 lg:shrink">
            <Link
              to={`/services/${s.id}`}
              className="flex h-full w-[7.5rem] flex-col gap-3 rounded-2xl bg-cement-50 p-3.5 transition-colors hover:bg-cement-100 active:bg-cement-200 lg:w-auto lg:flex-row lg:items-center lg:gap-3.5"
            >
              <span className="shrink-0 text-navy-950">{renderServiceLogo(s.id, "h-8 w-8")}</span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold leading-tight text-navy-950">{s.shortName || s.name}</span>
                <span className="mt-1 block text-xs leading-snug text-slate-600">{s.subtitle}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
