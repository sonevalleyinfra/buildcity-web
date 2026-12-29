import { useId } from "react";
import { Link } from "react-router-dom";
import { ChatIcon, ChevronRightIcon, PhoneIcon, ReceiptIcon, RefreshIcon, TruckIcon, WhatsAppIcon } from "../ui/Icons";
import SlideSheet from "../ui/SlideSheet";
import { SUPPORT_PHONES, whatsAppLink } from "../../config/support";
import { useAdmin } from "../../context/AdminContext";
import { useAuth } from "../../context/AuthContext";

const ROW = "flex min-h-14 items-center gap-3.5 rounded-xl px-1 py-2 text-[15px] font-semibold text-navy-950 transition-colors hover:bg-cement-50";
const Icon = ({ of: Glyph, className = "bg-cement-100 text-navy-950" }) => (
  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${className}`}><Glyph className="h-5 w-5" /></span>
);

/** Every way to reach BuildCity, and the pages that answer the most common questions */
export default function HelpSheet({ open, onClose }) {
  const id = useId();
  const { user } = useAuth();
  const { assistantOpen } = useAdmin();
  const answers = [
    ...(assistantOpen ? [{ to: "/ask", icon: ChatIcon, label: "Ask about materials and prices" }] : []),
    ...(user ? [{ to: "/orders", icon: ReceiptIcon, label: "Where is my order?" }] : []),
    { to: "/shipping", icon: TruckIcon, label: "How delivery works" },
    { to: "/refund", icon: RefreshIcon, label: "Returns and refunds" },
  ];
  return (
    <SlideSheet open={open} onClose={onClose} labelledBy={id}>
      <h2 id={id} className="display pr-12 text-[26px] text-navy-950">How can we help?</h2>
      <ul className="mt-4">
        <li>
          <a href={whatsAppLink("Hello BuildCity, I need help.")} target="_blank" rel="noopener noreferrer" className={ROW}>
            <Icon of={WhatsAppIcon} className="bg-[#128C7E] text-white" /> Chat on WhatsApp
          </a>
        </li>
        {SUPPORT_PHONES.map((phone) => (
          <li key={phone.href}>
            <a href={phone.href} className={ROW}><Icon of={PhoneIcon} /> <span className="tabular-nums">Call {phone.display}</span></a>
          </li>
        ))}
      </ul>
      <ul className="mt-3 border-t border-cement-200 pt-3">
        {answers.map((a) => (
          <li key={a.to}>
            <Link to={a.to} onClick={onClose} className={ROW}>
              <Icon of={a.icon} /> <span className="flex-1">{a.label}</span> <ChevronRightIcon className="h-5 w-5 text-slate-500" />
            </Link>
          </li>
        ))}
      </ul>
    </SlideSheet>
  );
}
