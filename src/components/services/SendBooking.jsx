import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { WhatsAppIcon } from "../ui/Icons";
import { SUPPORT_PHONES } from "../../config/support";
import { bookingRows } from "../../utils/serviceBooking";

/** The booking is only on this device. BuildCity gets it when the customer sends the message, and this page can't know whether they did. */
export default function SendBooking({ booking, link, onChange }) {
  const heading = useRef(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <div className="mx-auto max-w-xl">
      <p className="inline-block rounded-lg bg-amber-100 px-2.5 py-1 text-sm font-semibold text-amber-900">Not sent yet</p>
      <h1 ref={heading} tabIndex={-1} className="display mt-3 text-[34px] text-navy-950 outline-none sm:text-[42px]">Press send in WhatsApp</h1>
      <p className="mt-3 text-base leading-snug text-slate-700">BuildCity gets your request only when you send it on WhatsApp. If it didn't open, or you closed it, open it again.</p>
      <a
        href={link} target="_blank" rel="noopener noreferrer"
        className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-[15px] font-semibold text-white transition-colors hover:bg-brand-700 active:scale-[0.98]"
      >
        <WhatsAppIcon className="h-5 w-5" /> Send booking on WhatsApp
      </a>
      <p className="mt-3 text-center text-sm text-slate-600">
        No WhatsApp? Call {SUPPORT_PHONES.map((p, i) => <span key={p.href}>{i > 0 && " or "}<a href={p.href} className="font-semibold text-navy-950 underline underline-offset-2 tabular-nums">{p.display}</a></span>)}
      </p>

      <div className="mt-9 flex items-baseline justify-between gap-4">
        <h2 className="text-[17px] font-semibold text-navy-950">Your booking</h2>
        <button type="button" onClick={onChange} className="cursor-pointer py-2 text-sm font-semibold text-brand-700 underline-offset-4 hover:underline">Change it</button>
      </div>
      <dl className="border-t-2 border-navy-950 text-[15px] leading-snug tabular-nums">
        {[["Reference", booking.reference], ...bookingRows(booking)].map(([label, text]) => (
          <div key={label} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-4 border-b border-cement-200 py-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <dt className="text-sm text-slate-600">{label}</dt>
            <dd className="min-w-0 break-words font-medium text-navy-950">{text}</dd>
          </div>
        ))}
      </dl>
      <Link to="/services" className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-xl bg-cement-100 px-5 text-[15px] font-semibold text-navy-950 transition-colors hover:bg-cement-200 active:scale-[0.98]">All services</Link>
    </div>
  );
}
