import Logo from "../components/Logo";
import { SUPPORT_PHONES_TEXT } from "../config/support";

const FOR_CUSTOMERS = {
  title: "Building material from local shops, delivered to your site",
  points: [
    { title: "Compare rates", text: "Cement, TMT bars, sand, gitti and paint from shops in your district" },
    { title: "Delivered to your site", text: "Each shop brings its part with its own vehicle" },
    { title: "Cash on delivery", text: "Check the material first, then pay" },
  ],
};
const FOR_PARTNERS = {
  title: "Your shop, open to every building site in the district",
  points: [
    { title: "Your rates and your stock", text: "Change them from your phone at any time" },
    { title: "Every order with its address and number", text: "Confirm it, load it and deliver it" },
    { title: "People to talk to", text: `Call ${SUPPORT_PHONES_TEXT}` },
  ],
};

/** Sign-in pages: the form, and on computers what BuildCity does for customers (or for partners) beside it */
export default function AuthLayout({ partner = false, children }) {
  const { title, points } = partner ? FOR_PARTNERS : FOR_CUSTOMERS;
  return (
    <div data-storefront className="flex min-h-screen bg-white">
      <div className="hidden flex-col justify-between bg-navy-950 p-12 lg:flex lg:w-[44%] xl:p-16">
        <Logo variant="light" size="lg" />
        <div className="max-w-lg">
          <p className="display text-[52px] text-white xl:text-[60px]">{title}</p>
          <ul className="mt-10 divide-y divide-white/15 border-t border-white/15">
            {points.map((p) => (
              <li key={p.title} className="py-4">
                <p className="text-[15px] font-semibold text-white">{p.title}</p>
                <p className="mt-0.5 text-sm text-slate-300">{p.text}</p>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-slate-400">© {new Date().getFullYear()} BuildCity</p>
      </div>

      <div className="flex min-h-screen flex-1 flex-col px-4 pb-8 pt-7 sm:px-10 lg:p-12">
        <div className="lg:hidden"><Logo size="md" /></div>
        <div className="mx-auto w-full max-w-[420px] pt-12 sm:pt-20 lg:my-auto lg:pt-0">{children}</div>
      </div>
    </div>
  );
}
