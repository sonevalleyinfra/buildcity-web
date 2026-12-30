import { Link } from "react-router-dom";
import Footer from "../../components/Footer";
import Navbar from "../../components/Navbar";
import { ChevronRightIcon } from "../../components/ui/Icons";
import MobileHeader from "../../components/ui/MobileHeader";
import { renderServiceLogo } from "../../data/serviceIcons";
import { constructionServices, serviceRates, varanasiServiceAreas } from "../../data/servicesData";
import { rupees } from "../../utils/priceDisplay";
import usePageTitle from "../../utils/usePageTitle";

/** The work BuildCity books, each with its two rates */
export default function ServicesHub() {
  usePageTitle("Construction services in Varanasi");
  return (
    <div data-storefront className="flex min-h-screen w-full max-w-full flex-col overflow-x-clip bg-white">
      <div className="hidden lg:block"><Navbar /></div>
      <MobileHeader title="Construction services" titleAs="p" />

      <main className="bc-fade-in mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-6 sm:px-6 lg:pt-14">
        <div className="max-w-2xl">
          <h1 className="display text-[34px] text-navy-950 sm:text-[44px] lg:text-[54px]">Construction services in Varanasi</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-slate-700 sm:text-base">
            Book the work with material included, or labour only. An engineer visits your site and gives you a written estimate before you decide.
            The visit and the estimate are free, and there is no advance to pay.
          </p>
        </div>

        <ul className="mt-8 grid border-t-2 border-navy-950 md:grid-cols-2 md:gap-x-14 lg:mt-12">
          {constructionServices.map((service) => (
            <li key={service.id} className="border-b border-cement-200">
              <Link to={`/services/${service.id}`} className="group flex h-full gap-4 py-5">
                <span className="flex h-16 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-cement-100 p-1">{renderServiceLogo(service.id, "h-full w-full")}</span>
                <div className="min-w-0 flex-1 text-sm leading-snug text-slate-600 tabular-nums">
                  <h2 className="text-[17px] font-semibold text-navy-950 transition-colors group-hover:text-brand-700">{service.name}</h2>
                  <p className="mt-0.5">{service.subServices.join(", ")}</p>
                  <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2">
                    {serviceRates(service).map(({ label, rate }) => (
                      <div key={label} className="flex flex-col-reverse">
                        <dt>{label}</dt>
                        <dd><span className="rate text-[22px] text-navy-950">₹{rupees(rate)}</span> / sq ft</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <ChevronRightIcon className="mt-0.5 h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>

        <section aria-labelledby="service-areas" className="mt-10 max-w-3xl">
          <h2 id="service-areas" className="text-[17px] font-semibold text-navy-950">Where we work</h2>
          <p className="mt-1.5 text-[15px] leading-relaxed text-slate-700">{varanasiServiceAreas.map((area) => area.name).join(", ")}.</p>
        </section>
      </main>
      <Footer />
    </div>
  );
}
