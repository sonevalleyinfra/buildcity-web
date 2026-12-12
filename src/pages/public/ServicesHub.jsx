import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import Navbar from "../../components/Navbar";
import MobileHeader from "../../components/ui/MobileHeader";
import Footer from "../../components/Footer";
import { ArrowRightIcon, CheckIcon, PinIcon, ShieldCheckIcon } from "../../components/ui/Icons";
import { constructionServices, varanasiServiceAreas } from "../../data/servicesData";
import { renderServiceLogo } from "../../data/serviceIcons";

const SERVICE_FILTERS = [
  { id: "all", label: "All Services", ids: null },
  { id: "structure", label: "Turnkey & Structure", ids: ["construction", "architect", "concrete"] },
  { id: "utilities", label: "Electrical & Plumbing", ids: ["electrical", "plumbing"] },
  { id: "finishing", label: "Finishing & Protection", ids: ["painting", "flooring", "waterproofing"] },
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
      <MobileHeader title="Construction services" subtitle="Varanasi · Free site visit" />

      <main className="bc-fade-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 pb-24 lg:pb-12 space-y-6">
        <nav aria-label="Breadcrumb" className="hidden lg:flex items-center gap-1.5 text-sm text-slate-500">
          <Link to="/" className="hover:text-navy-950 transition-colors">Home</Link>
          <span className="text-slate-300">/</span>
          <span className="text-navy-950 font-medium">Construction Services (Varanasi)</span>
        </nav>

        {/* Varanasi Hero Banner */}
        <section className="bg-navy-950 text-white rounded-3xl p-5 sm:p-8 relative overflow-hidden">
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-orange-300 text-xs font-semibold">
                <PinIcon className="h-3.5 w-3.5" />
                <span>Serving Varanasi · {varanasiServiceAreas.length} Zones Covered</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Varanasi Construction &amp; Pro Services
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Choose <strong className="text-white">With Material (Turnkey)</strong> or{" "}
                <strong className="text-white">Labour Only</strong> packages. Book a free engineer site inspection anywhere in Varanasi with transparent per-sq.ft rates.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 lg:max-w-xs lg:justify-end">
              {varanasiServiceAreas.slice(0, 6).map((area) => (
                <span
                  key={area.id}
                  className="px-2.5 py-1 rounded-lg bg-white/10 text-slate-200 text-[11px] font-medium"
                >
                  {area.name}
                </span>
              ))}
              <span className="px-2.5 py-1 rounded-lg bg-brand-600/80 text-white text-[11px] font-semibold">
                +{varanasiServiceAreas.length - 6} more zones
              </span>
            </div>
          </div>
        </section>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {SERVICE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setActiveFilter(f.id)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeFilter === f.id
                  ? "bg-navy-950 text-white shadow-xs"
                  : "bg-white text-slate-700 ring-1 ring-slate-200/80 hover:bg-slate-100"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Services Grid */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {filteredServices.map((service) => (
            <Link
              key={service.id}
              to={`/services/${service.id}`}
              className="group bg-white rounded-2xl p-5 sm:p-6 ring-1 ring-slate-200/80 hover:ring-brand-500/50 hover:shadow-[0_12px_28px_-16px_rgba(15,23,42,0.25)] transition-all flex flex-col justify-between gap-4"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div
                      className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ring-1 ring-slate-200/70"
                      style={{ backgroundColor: service.bg }}
                    >
                      {renderServiceLogo(service.id, "w-8 h-8") || (
                        <span className="text-2xl">{service.icon}</span>
                      )}
                    </div>
                    <div>
                      <h2 className="text-base sm:text-lg font-semibold text-navy-950 group-hover:text-brand-600 transition-colors">
                        {service.name}
                      </h2>
                      <p className="text-xs text-slate-500 font-medium">
                        {service.subtitle} · Varanasi
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                    <CheckIcon className="h-3 w-3" strokeWidth={2.6} /> Free Visit
                  </span>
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
                <div className="flex items-center gap-4 text-xs">
                  <div>
                    <span className="text-slate-400 block text-[11px]">With Material</span>
                    <span className="font-bold text-brand-600 tabular-nums">
                      ₹{service.withMaterialRate.toLocaleString("en-IN")}/{service.unit}
                    </span>
                  </div>
                  <div className="h-6 w-px bg-slate-200" />
                  <div>
                    <span className="text-slate-400 block text-[11px]">Labour Only</span>
                    <span className="font-bold text-navy-950 tabular-nums">
                      ₹{service.withoutMaterialRate.toLocaleString("en-IN")}/{service.unit}
                    </span>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-navy-950 group-hover:bg-brand-600 text-white text-xs font-semibold transition-colors">
                  <span>Open</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>
          ))}
        </section>

        {/* Bottom Assurance */}
        <section className="bg-white rounded-2xl p-4 sm:p-5 ring-1 ring-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-2.5">
            <ShieldCheckIcon className="h-5 w-5 text-emerald-600 shrink-0" />
            <span>
              <strong className="text-navy-950">Zero Token Fee:</strong> Free Varanasi site survey, lane-access assessment, and written BOQ before you commit.
            </span>
          </div>
          <Link to="/" className="text-brand-600 font-semibold hover:underline shrink-0">
            ← Back to Storefront
          </Link>
        </section>
      </main>

      <Footer />
    </div>
  );
}
