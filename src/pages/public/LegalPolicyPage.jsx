import { Link, useLocation, useParams } from "react-router-dom";
import Logo from "../../components/Logo";
import { MailIcon, PhoneIcon, WhatsAppIcon } from "../../components/ui/Icons";
import { SUPPORT_PHONES, whatsAppLink } from "../../config/support";
import { COMPANY_CONTACT, POLICIES } from "../../data/legalPolicies";
import usePageTitle from "../../utils/usePageTitle";

const TABS = [
  { key: "terms", label: "Terms", path: "/terms" },
  { key: "privacy", label: "Privacy", path: "/privacy" },
  { key: "refund", label: "Returns and refunds", path: "/refund" },
  { key: "shipping", label: "Delivery", path: "/shipping" },
];

// The app stores and older links use several addresses for the same policy
const keyOfPath = (path) =>
  (path.includes("privacy") && "privacy") || (/refund|return/.test(path) && "refund") || (/shipping|delivery/.test(path) && "shipping") || (path.includes("terms") && "terms") || "privacy";

const CONTACT = "flex min-h-11 items-center gap-2.5 text-[15px] font-semibold text-navy-950 transition-colors hover:text-brand-700 tabular-nums";

/** Terms, privacy, returns and delivery: long texts, so nothing here competes with the reading */
export default function LegalPolicyPage({ defaultPolicyId }) {
  const { pathname } = useLocation();
  const { policy: param } = useParams();
  const key = [defaultPolicyId, param?.toLowerCase()].find((k) => k && POLICIES[k]) || keyOfPath(pathname.toLowerCase());
  const policy = POLICIES[key];
  const officer = COMPANY_CONTACT.grievanceOfficer;
  usePageTitle(policy.title);

  return (
    <div data-storefront className="min-h-screen w-full max-w-full overflow-x-clip bg-white">
      <header className="border-b border-cement-200">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" aria-label="BuildCity home"><Logo size="sm" /></Link>
          <Link to="/" className="inline-flex h-11 items-center rounded-xl px-3 text-sm font-semibold text-navy-950 transition-colors hover:bg-cement-100">Back to store</Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-6 sm:px-6 lg:pt-10">
        <nav aria-label="Policies" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {TABS.map((tab) => (
            <Link
              key={tab.key} to={tab.path} replace aria-current={tab.key === key ? "page" : undefined}
              className={`inline-flex h-11 shrink-0 items-center rounded-xl px-4 text-sm font-semibold transition-colors ${tab.key === key ? "bg-navy-950 text-white" : "bg-cement-100 text-navy-950 hover:bg-cement-200"}`}
            >
              {tab.label}
            </Link>
          ))}
        </nav>

        <div className="mt-8 lg:mt-12 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-16">
          <article key={key} className="bc-fade-in max-w-[42rem]">
            <h1 className="display text-[34px] text-navy-950 sm:text-[44px]">{policy.title}</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-slate-600">{policy.subtitle}</p>
            <p className="mt-1 text-sm text-slate-600">Last updated {policy.lastUpdated}</p>
            <div className="mt-8 space-y-8 border-t-2 border-navy-950 pt-7">
              {policy.sections.map((section) => (
                <section key={section.heading}>
                  <h2 className="text-[17px] font-semibold text-navy-950">{section.heading}</h2>
                  <p className="selectable-text mt-2 whitespace-pre-line break-words text-[15px] leading-relaxed text-slate-700">{section.content}</p>
                </section>
              ))}
            </div>
            <p className="mt-10 border-t border-cement-200 pt-5 text-sm text-slate-600">Governed in accordance with the laws of India.</p>
          </article>

          <aside className="mt-12 rounded-2xl bg-cement-50 p-5 sm:p-6 lg:sticky lg:top-6 lg:mt-0">
            <h2 className="text-[17px] font-semibold text-navy-950">Grievance officer</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">Under the Information Technology Act and the Consumer Protection (E-Commerce) Rules.</p>
            <p className="mt-3 text-[15px] text-navy-950">{officer.name}</p>
            <a href={`tel:+91${officer.contact}`} className={CONTACT}><PhoneIcon className="h-[18px] w-[18px] shrink-0 text-slate-600" /> +91 {officer.contact}</a>
            <a href={`mailto:${officer.email}`} className={CONTACT}><MailIcon className="h-[18px] w-[18px] shrink-0 text-slate-600" /> <span className="min-w-0 break-all">{officer.email}</span></a>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{COMPANY_CONTACT.address}, {COMPANY_CONTACT.city}, {COMPANY_CONTACT.state}</p>

            <h2 className="mt-6 border-t border-cement-200 pt-5 text-[17px] font-semibold text-navy-950">Help with an order</h2>
            <a href={whatsAppLink("Hello BuildCity, I need help.")} target="_blank" rel="noopener noreferrer" className={`mt-1 ${CONTACT}`}><WhatsAppIcon className="h-[18px] w-[18px] shrink-0 text-emerald-600" /> WhatsApp</a>
            {SUPPORT_PHONES.map((phone) => (
              <a key={phone.href} href={phone.href} className={CONTACT}><PhoneIcon className="h-[18px] w-[18px] shrink-0 text-slate-600" /> {phone.display}</a>
            ))}
          </aside>
        </div>
      </main>
    </div>
  );
}
