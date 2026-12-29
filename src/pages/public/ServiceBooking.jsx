import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useNavigationType, useParams, useSearchParams } from "react-router-dom";
import Footer from "../../components/Footer";
import Navbar from "../../components/Navbar";
import EstimateStep from "../../components/services/EstimateStep";
import SendBooking from "../../components/services/SendBooking";
import VisitStep from "../../components/services/VisitStep";
import MobileHeader from "../../components/ui/MobileHeader";
import useCheckedForm from "../../components/ui/useCheckedForm";
import { whatsAppLink } from "../../config/support";
import { useAuth } from "../../context/AuthContext";
import { GRADES } from "../../data/servicesData";
import { realName } from "../../utils/customerName";
import { rupees } from "../../utils/priceDisplay";
import { VISIT_TIMES, areaFrom, bookingMessage, findService, lakhText, newReference, serviceEstimate, visitDays, visitProblems, wayText } from "../../utils/serviceBooking";
import tenDigits from "../../utils/tenDigits";
import usePageTitle from "../../utils/usePageTitle";

// Tapping a link is what works everywhere, also inside the phone app
function openWhatsApp(url) {
  const link = document.createElement("a");
  Object.assign(link, { href: url, target: "_blank", rel: "noopener noreferrer" });
  link.click();
}

/**
 * Books the visit of an engineer: see the price, say where and when, send it on WhatsApp.
 * The step and the price choices are in the address (?step=details&mode=with_material&tier=basic&area=2000), so Back and a
 * refresh keep them, and the home price calculator can fill them in.
 */
export default function ServiceBooking() {
  const { serviceId } = useParams();
  const [params] = useSearchParams();
  const service = findService(serviceId || params.get("service"));
  if (!serviceId || !service) return <Navigate to={service ? `/services/${service.id}` : "/services"} replace />;
  return <Booking key={service.id} service={service} />;
}

function Booking({ service }) {
  const [params] = useSearchParams();
  const { state } = useLocation();
  const navType = useNavigationType();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [earlier] = useState(state?.booking); // the page was refreshed on its last step
  const [reference] = useState(() => earlier?.reference || newReference());
  const [chosen, setChosen] = useState(() => ({
    withMaterial: params.get("mode") !== "without_material",
    grade: GRADES.some((g) => g.id === params.get("tier")) ? params.get("tier") : "premium",
    area: earlier?.area || areaFrom(params.get("area")) || service.defaultArea,
    works: earlier?.works || [],
    brands: earlier?.brands || {},
  }));
  const [ownBrands, setOwnBrands] = useState(() => params.get("mode") === "customize" || Object.keys(chosen.brands).length > 0);
  const form = useCheckedForm(
    () => earlier?.visit || ({ fullName: realName(user?.name), phone: tenDigits(user?.phone), line: "", place: "", day: visitDays()[0].value, time: VISIT_TIMES[0].value, site: {}, note: "" }),
    visitProblems
  );

  const sent = params.get("step") === "send" ? state?.booking : null;
  const step = sent ? "send" : params.get("step") === "details" ? "details" : "price";
  const { withMaterial, grade } = chosen;
  const choice = { service, ...chosen };
  usePageTitle(step === "price" ? `${service.name} in Varanasi` : step === "details" ? "Book a free site visit" : "Send your booking");

  // The next step starts at its top; going back returns to where the page was
  useEffect(() => {
    if (navType === "PUSH") window.scrollTo(0, 0);
  }, [step, navType]);

  const addressOf = (to, { withMaterial: material, grade: tier, area } = chosen) =>
    `?${new URLSearchParams({ ...(to === "price" ? {} : { step: to }), mode: material ? "with_material" : "without_material", ...(material ? { tier } : {}), ...(area > 0 && area !== service.defaultArea ? { area } : {}) })}`;
  const change = (part) => {
    const next = { ...chosen, ...part };
    setChosen(next);
    if (next.withMaterial !== withMaterial || next.grade !== grade) navigate(addressOf("price", next), { replace: true });
  };

  const send = (visit) => {
    const booking = { ...chosen, reference, service: service.id, brands: withMaterial && ownBrands ? chosen.brands : {}, visit };
    openWhatsApp(whatsAppLink(bookingMessage(booking)));
    navigate(addressOf("send"), { state: { booking } });
  };

  const { total } = serviceEstimate(choice);
  return (
    <div data-storefront className="flex min-h-screen w-full max-w-full flex-col overflow-x-clip bg-white">
      <div className="hidden lg:block"><Navbar /></div>
      <MobileHeader title="Book a service" titleAs="p" fallback="/services" />

      <main className="bc-fade-in mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-6 sm:px-6 lg:pt-12">
        {step === "send" && <SendBooking booking={sent} link={whatsAppLink(bookingMessage(sent))} onChange={() => navigate(-1)} />}
        {step === "price" && (
          <>
            <Link to="/services" className="mb-3 hidden text-sm font-medium text-slate-600 hover:text-navy-950 lg:inline-block">All services</Link>
            <h1 className="display mb-6 text-[34px] text-navy-950 sm:text-[42px] lg:mb-9 lg:text-[50px]">{service.name}</h1>
            <EstimateStep choice={choice} onChange={change} ownBrands={ownBrands} onOwnBrands={setOwnBrands} onNext={() => navigate(addressOf("details"))} />
          </>
        )}
        {step === "details" && (
          <div className="mx-auto max-w-2xl">
            <h1 className="display text-[34px] text-navy-950 sm:text-[42px]">Book a free site visit</h1>
            <div className="mb-7 mt-4 flex items-start justify-between gap-4 rounded-2xl bg-cement-50 px-4 py-3.5 text-sm leading-snug text-slate-700 tabular-nums">
              <p>
                <span className="block text-[15px] font-semibold text-navy-950">{service.name}</span>
                {wayText(choice)}, {rupees(chosen.area)} sq ft, about {lakhText(total)}
              </p>
              <Link to={addressOf("price")} className="-my-2 shrink-0 py-2 font-semibold text-brand-700 underline-offset-4 hover:underline">Change</Link>
            </div>
            <VisitStep service={service} form={form} onSend={send} />
          </div>
        )}
      </main>
      {step === "price" && <Footer />}
    </div>
  );
}
