import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import Navbar from "../Navbar";
import DoneTick from "../ui/DoneTick";
import { useHelp } from "../help/useHelp";
import { realName } from "../../utils/customerName";
import { formatOrderNumber } from "../../utils/formatId";
import { rupees } from "../../utils/priceDisplay";

const shopOf = (order) => (order.vendorName && order.vendorName !== "District Vendor" ? order.vendorName : "The shop");

/** The page after an order: what was ordered from whom, what happens next, and the cash to keep ready. orders: one for each shop. */
export default function OrderPlaced({ orders, isDuplicate }) {
  const openHelp = useHelp();
  const heading = useRef(null);
  useEffect(() => {
    window.scrollTo(0, 0); // the button that was tapped is at the bottom of a long page
    heading.current?.focus({ preventScroll: true });
  }, []);

  const several = orders.length > 1;
  const total = orders.reduce((sum, o) => sum + Number(o.totalAmount || o.total || 0), 0);
  const address = orders[0].address || {};
  const firstName = realName(address.fullName).split(" ")[0];
  const steps = [
    several ? "Each shop confirms its part. You can follow them under Orders." : `${shopOf(orders[0])} confirms your order. You can follow it under Orders.`,
    `${several ? "Each brings its own load" : "They bring it"} to ${address.street || address.line || "your site"}${address.city ? `, ${address.city}` : ""}.`,
    several ? "Check the material, then pay that shop in cash." : "Check the material, then pay in cash.",
  ];

  return (
    <div data-storefront className="min-h-screen bg-white pb-16">
      <div className="hidden lg:block"><Navbar /></div>
      <main className="mx-auto max-w-xl px-5 pt-[max(3rem,calc(env(safe-area-inset-top)+2rem))] sm:pt-16">
        <DoneTick />
        <h1 ref={heading} tabIndex={-1} className="display mt-5 text-center text-[38px] text-navy-950 outline-none">Order placed</h1>
        <p className="mx-auto mt-2 max-w-sm text-balance text-center text-base leading-snug text-slate-600">
          {isDuplicate ? "This order had already reached us, so it was not placed a second time." : `Thank you${firstName ? `, ${firstName}` : ""}. ${several ? `${orders.length} shops have your order now.` : "The shop has your order now."}`}
        </p>

        <ul className="mt-9 border-t-2 border-navy-950 tabular-nums">
          {orders.map((order) => (
            <li key={order.id} className="flex items-baseline justify-between gap-4 border-b border-cement-200 py-3.5">
              <div className="min-w-0 text-sm leading-snug text-slate-600">
                <p className="break-words text-[15px] font-semibold text-navy-950">{shopOf(order)}</p>
                <p className="mt-0.5">Order <span className="select-text">{formatOrderNumber(order)}</span></p>
              </div>
              <p className="shrink-0 text-[15px] font-semibold text-navy-950">₹{rupees(order.totalAmount || order.total)}</p>
            </li>
          ))}
          <li className="flex items-baseline justify-between gap-4 pt-4">
            <p className="text-[15px] font-semibold text-navy-950">Cash to keep ready</p>
            <p className="rate text-[30px] text-navy-950">₹{rupees(total)}</p>
          </li>
        </ul>

        <h2 className="mt-9 text-[15px] font-semibold text-navy-950">What happens next</h2>
        <ol className="mt-3">
          {steps.map((step, i) => (
            <li key={step} className="relative flex gap-3.5 pb-5 last:pb-0">
              {i < steps.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-[5px] top-2 w-0.5 bg-cement-200" />}
              <span aria-hidden="true" className="relative mt-1.5 h-3 w-3 shrink-0 rounded-full border-2 border-navy-950 bg-white" />
              <span className="min-w-0 break-words text-[15px] leading-snug text-slate-700">{step}</span>
            </li>
          ))}
        </ol>

        <div className="mt-9 grid gap-3 sm:grid-cols-2">
          <Link
            to={several ? "/orders" : `/orders/${orders[0].id}`} replace
            className="inline-flex h-12 shrink-0 items-center justify-center rounded-xl bg-brand-600 px-5 text-[15px] font-semibold text-white transition-colors hover:bg-brand-700 active:scale-[0.98]"
          >
            {several ? `View all ${orders.length} orders` : "View order"}
          </Link>
          <Link to="/" replace className="inline-flex h-12 shrink-0 items-center justify-center rounded-xl bg-cement-100 px-5 text-[15px] font-semibold text-navy-950 transition-colors hover:bg-cement-200 active:scale-[0.98]">
            Continue shopping
          </Link>
        </div>
        <p className="mt-6 text-center text-sm text-slate-600">
          Something to change?{" "}
          <button type="button" onClick={openHelp} className="cursor-pointer py-2 font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-600">Talk to us</button>
        </p>
      </main>
    </div>
  );
}
