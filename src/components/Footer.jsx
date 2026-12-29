import { useMemo } from "react";
import { Link } from "react-router-dom";
import { SUPPORT_PHONES, whatsAppLink } from "../config/support";
import { useStorefront } from "../context/AdminContext";
import { useRegion } from "../context/RegionContext";
import Logo from "./Logo";
import { COMPANY_CONTACT } from "../data/legalPolicies";
import { categoryGroups } from "../utils/browse";
import { PhoneIcon, PinIcon, RupeeIcon, ShieldCheckIcon, TruckIcon, WhatsAppIcon } from "./ui/Icons";

const TRUST_POINTS = [
  { icon: ShieldCheckIcon, title: "Genuine brands", text: "Sourced from authorised dealers" },
  { icon: TruckIcon, title: "District delivery", text: "Free on eligible orders" },
  { icon: RupeeIcon, title: "Cash on delivery", text: "Pay when material reaches site" },
  { icon: PinIcon, title: "Order tracking", text: "Status updates till delivery" },
];

const COMPANY_LINKS = [
  { name: "Construction services", path: "/services" },
  { name: "Partner login", path: "/vendor/login" },
  { name: "Terms & conditions", path: "/terms" },
  { name: "Privacy policy", path: "/privacy" },
  { name: "Returns & refunds", path: "/refund" },
  { name: "Shipping & delivery", path: "/shipping" },
];

function LinkColumn({ title, links, className = "" }) {
  return (
    <nav className={className} aria-label={title}>
      <h3 className="display mb-1.5 text-[19px] text-white">{title}</h3>
      <ul className="text-sm">
        {links.map((item) => (
          <li key={item.path}>
            {/* 40px rows on phones so each link is easy to tap */}
            <Link to={item.path} className="flex min-h-10 items-center text-slate-400 transition-colors hover:text-white lg:min-h-8">
              {item.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const actionClass =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-white/5 text-sm font-semibold text-white ring-1 ring-inset ring-white/15 transition-colors hover:bg-white/10";
// Taller than its text, so it is easy to tap; the margin takes the extra height back
const contactLink = "-my-1.5 inline-block py-1.5 font-medium text-slate-200 transition-colors hover:text-white";

export default function Footer() {
  const { grievanceOfficer: officer, email, address, city } = COMPANY_CONTACT;
  const { products } = useStorefront();
  const { region } = useRegion();
  // Only what is on sale here: no link leads to an empty page
  const materials = useMemo(
    () => [
      ...categoryGroups(products, region).map((g) => ({ name: g.name, path: g.to })),
      { name: "All materials", path: "/categories" },
      { name: "Aaj ka rate", path: "/rates" },
      { name: "Home price calculator", path: "/calculator" },
    ],
    [products, region]
  );

  return (
    <footer data-storefront className="relative z-20 bg-navy-950 pb-24 pt-8 text-slate-300 lg:pb-8 lg:pt-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <ul className="grid grid-cols-2 gap-x-4 gap-y-4 border-b border-white/10 pb-6 md:grid-cols-4 lg:pb-8">
          {TRUST_POINTS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex items-center gap-2.5 md:items-start md:gap-3">
              <Icon className="h-5 w-5 shrink-0 text-brand-400" />
              <span className="min-w-0">
                <span className="block text-[13px] font-medium text-white md:text-sm">{title}</span>
                <span className="hidden text-xs leading-snug text-slate-400 md:block">{text}</span>
              </span>
            </li>
          ))}
        </ul>

        <div className="grid grid-cols-2 gap-x-4 gap-y-7 py-7 lg:grid-cols-12 lg:gap-10 lg:py-8">
          <div className="col-span-2 space-y-4 lg:col-span-4">
            <Link to="/" aria-label="BuildCity home" className="inline-block rounded-lg">
              <Logo variant="light" size="md" />
            </Link>
            <p className="display max-w-[19ch] text-[26px] leading-[1.1] text-white">Building material from local shops, delivered to your site</p>
            <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
              <a href={SUPPORT_PHONES[0].href} className={actionClass}>
                <PhoneIcon className="h-4 w-4" />
                Call us
              </a>
              <a href={whatsAppLink("Hello BuildCity, I need help.")} target="_blank" rel="noopener noreferrer" className={actionClass}>
                <WhatsAppIcon className="h-4 w-4" />
                WhatsApp
              </a>
            </div>
          </div>

          <LinkColumn title="Materials" links={materials} className="lg:col-span-2" />
          <LinkColumn title="Company" links={COMPANY_LINKS} className="lg:col-span-3" />

          <div className="col-span-2 border-t border-white/10 pt-6 lg:col-span-3 lg:border-0 lg:pt-0">
            <h3 className="display mb-3 text-[19px] text-white">Contact & grievance</h3>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs text-slate-400">Help & support</dt>
                <dd className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1">
                  {SUPPORT_PHONES.map((phone) => (
                    <a key={phone.href} href={phone.href} className={`${contactLink} tabular-nums`}>
                      +91 {phone.display}
                    </a>
                  ))}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Grievance officer</dt>
                <dd className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 font-medium text-slate-200">
                  <span>{officer.name}</span>
                  <a href={`tel:+91${officer.contact}`} className={`${contactLink} tabular-nums`}>
                    +91 {officer.contact.replace(/(\d{5})(\d{5})/, "$1 $2")}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Email</dt>
                <dd className="mt-0.5">
                  <a href={`mailto:${email}`} className={`${contactLink} break-words`}>{email}</a>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Registered address</dt>
                <dd className="mt-0.5 leading-snug text-slate-300">{address}, {city}</dd>
              </div>
            </dl>
          </div>
        </div>

        <p className="border-t border-white/10 pt-5 text-xs leading-relaxed text-slate-400">
          © {new Date().getFullYear()} BuildCity. All rights reserved. Governed by the applicable laws of India.
        </p>
      </div>
    </footer>
  );
}
