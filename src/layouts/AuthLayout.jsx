import Logo from "../components/Logo";

const features = [
  { title: "Genuine material", sub: "Cement, steel, paint and more" },
  { title: "Local shops", sub: "Sold by dealers in your district" },
  { title: "Site delivery", sub: "Brought to your address" },
  { title: "Cash on delivery", sub: "Pay when it arrives" },
];

export default function AuthLayout({ children }) {
  return (
    <div className="flex min-h-screen bg-surface">
      {/* Brand panel, desktop only */}
      <div className="hidden flex-col justify-between bg-navy-950 p-12 lg:flex lg:w-[44%]">
        <Logo variant="light" size="lg" />

        <div className="max-w-md">
          <h2 className="text-4xl font-semibold leading-tight tracking-tight text-white">
            Building material, delivered to your site
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-300">
            Compare rates from local shops, order in minutes and pay on delivery.
          </p>

          <ul className="mt-10 grid grid-cols-2 gap-x-8 gap-y-6 border-t border-white/10 pt-8">
            {features.map((f) => (
              <li key={f.title}>
                <p className="text-sm font-semibold text-white">{f.title}</p>
                <p className="mt-1 text-sm text-slate-400">{f.sub}</p>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-slate-400">© {new Date().getFullYear()} BuildCity. All rights reserved.</p>
      </div>

      {/* Form */}
      <div className="flex min-h-screen flex-1 flex-col px-4 py-8 sm:px-10 lg:p-12">
        <div className="flex justify-center lg:hidden">
          <Logo size="md" />
        </div>
        <div className="m-auto w-full max-w-[420px] py-8">{children}</div>
      </div>
    </div>
  );
}
