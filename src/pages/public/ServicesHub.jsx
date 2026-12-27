import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import Navbar from "../../components/Navbar";
import MobileHeader from "../../components/ui/MobileHeader";
import Footer from "../../components/Footer";
import { ArrowRightIcon, PinIcon, ShieldCheckIcon } from "../../components/ui/Icons";
import { constructionServices, varanasiServiceAreas } from "../../data/servicesData";
import { renderServiceLogo } from "../../data/serviceIcons";

const SERVICE_FILTERS = [
  { id: "all", label: "All services", ids: null },
  { id: "structure", label: "Structure", ids: ["construction", "architect", "concrete"] },
  { id: "utilities", label: "Electrical & plumbing", ids: ["electrical", "plumbing"] },
  { id: "finishing", label: "Finishing", ids: ["painting", "flooring", "waterproofing"] },
];

export default function ServicesHub() {
  const [activeFilter, setActiveFilter] = useState("all");

  const filteredServices = useMemo(() => {
    const filter = SERVICE_FILTERS.find((f) => f.id === activeFilter);
    if (!filter?.ids) return constructionServices;
    return constructionServices.filter((s) => filter.ids.includes(s.id));
  }, [activeFilter]);

  return (
    <div data-storefront className="min-h-screen bg-slate-50 flex flex-col selection:bg-brand-500 selection:text-white">
      <div className="hidden lg:block">
        <Navbar />
      </div>
      <MobileHeader title="Construction services" subtitle="Available in Varanasi" />

      <main className="bc-fade-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6 pb-10 lg:pb-12 space-y-6">
        <nav aria-label="Breadcrumb" className="hidden lg:flex items-center gap-1.5 text-sm text-slate-500">
          <Link to="/" className="hover:text-navy-950 transition-colors">Home</Link>
          <span className="text-slate-300">/</span>
          <span className="text-navy-950 font-medium">Construction services</span>
        </nav>

        <section className="rounded-2xl bg-navy-950 p-5 text-white sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Construction services in Varanasi</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            Book the work with material included, or labour only. An engineer visits your site and gives you a written estimate before you commit.
          </p>
          <p className="mt-4 flex items-start gap-2 border-t border-white/10 pt-4 text-sm text-slate-300">
            <PinIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand-400" />
            <span>
              {varanasiServiceAreas.slice(0, 6).map((area) => area.name).join(", ")} and {varanasiServiceAreas.length - 6} more areas
            </span>
          </p>
        </section>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar p-px">
          {SERVICE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setActiveFilter(f.id)}
              className={`h-10 px-4 rounded-xl text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeFilter === f.id
                  ? "bg-navy-950 text-white"
                  : "bg-white text-slate-700 ring-1 ring-slate-200/80 hover:bg-slate-100"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Services Grid */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredServices.map((service) => (
            <Link
              key={service.id}
              to={`/services/${service.id}`}
              className="group bg-white rounded-2xl p-5 sm:p-6 ring-1 ring-slate-200/80 hover:ring-slate-300 hover:shadow-[0_12px_28px_-16px_rgba(15,23,42,0.25)] transition-shadow flex flex-col justify-between gap-4"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div
                      className="w-14 h-14 rounded-xl bg-slate-100 flex items-center justify-center shrink-0"
                    >
                      {renderServiceLogo(service.id, "w-8 h-8")}
                    </div>
                    <div>
                      <h2 className="text-base sm:text-lg font-semibold text-navy-950 group-hover:text-brand-600 transition-colors">
                        {service.name}
                      </h2>
                      <p className="text-sm text-slate-500">
                        {service.subtitle}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Sub-services chips */}
                <div className="flex flex-wrap gap-1.5">
                  {service.subServices.map((sub) => (
                    <span
                      key={sub}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-medium"
                    >
                      {sub}
                    </span>
                  ))}
                </div>
              </div>

              {/* Rate comparison + CTA */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-4 text-sm">
                  <div>
                    <span className="text-slate-500 block text-xs">With material</span>
                    <span className="font-semibold text-navy-950 tabular-nums">
                      ₹{service.withMaterialRate.toLocaleString("en-IN")}/{service.unit}
                    </span>
                  </div>
                  <div className="h-6 w-px bg-slate-200" />
                  <div>
                    <span className="text-slate-500 block text-xs">Labour only</span>
                    <span className="font-semibold text-navy-950 tabular-nums">
                      ₹{service.withoutMaterialRate.toLocaleString("en-IN")}/{service.unit}
                    </span>
                  </div>
                </div>

                <span className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-brand-600/80 px-4 text-sm font-semibold text-brand-700 transition-colors group-hover:bg-brand-50">
                  <span>Book</span>
                  <ArrowRightIcon className="h-4 w-4" />
                </span>
              </div>
            </Link>
          ))}
        </section>

        <section className="flex items-center gap-3 rounded-2xl bg-white p-4 text-sm text-slate-600 ring-1 ring-slate-200/80 sm:p-5">
          <ShieldCheckIcon className="h-5 w-5 shrink-0 text-emerald-600" />
          <p>No advance payment. The site visit and written estimate are free.</p>
        </section>
      </main>

      <Footer />
    </div>
  );
}
