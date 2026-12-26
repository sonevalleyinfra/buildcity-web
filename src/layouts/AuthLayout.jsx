import Logo from "../components/Logo";

const features = [
  { title: "Top Quality Products", sub: "Cement, Steel, Paints & more" },
  { title: "Best Prices", sub: "Competitive prices, great value" },
  { title: "Fast Delivery", sub: "Quick delivery across your city" },
  { title: "Cash on Delivery", sub: "Pay in cash when it arrives" },
];

export default function AuthLayout({ children, footerRight }) {
  return (
    <div className="min-h-screen flex bg-surface">
      {/* Left brand panel - hidden on mobile */}
      <div className="hidden lg:flex lg:w-[44%] relative bg-navy-900 overflow-hidden flex-col justify-between p-12">
        {/* background glow */}
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-brand-500/20 blur-3xl" />
        <div className="absolute bottom-0 left-0 w-72 h-72 rounded-full bg-brand-400/10 blur-3xl" />

        <div className="relative z-10">
          <Logo variant="light" size="lg" />
        </div>

        <div className="relative z-10">
          <h1 className="text-white text-4xl font-extrabold leading-tight mb-3">
            Build Better,
            <br />
            With Build City
          </h1>
          <p className="text-white/60 text-base mb-10 max-w-sm">
            Quality products. Best prices. Reliable service. Everything for
            your next project, in one place.
          </p>

          <div className="grid grid-cols-2 gap-5">
            {features.map((f) => (
              <div key={f.title} className="flex items-start gap-3">
                <span className="mt-1 h-2 w-2 rounded-full bg-brand-400 shrink-0" />
                <div>
                  <div className="text-white text-sm font-semibold">
                    {f.title}
                  </div>
                  <div className="text-white/50 text-xs mt-0.5">{f.sub}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 text-white/40 text-xs">
          © {new Date().getFullYear()} Build City. All rights reserved.
        </div>
      </div>

      {/* Right form panel */}
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-10 lg:p-12 relative min-h-screen">
        <div className="lg:hidden flex justify-center">
          <Logo size="md" />
        </div>
        <div className="hidden lg:block"></div>

        <div className="w-full max-w-[420px] mx-auto my-auto py-4">
          {children}
        </div>

        {/* Bottom container slot for exact bottom-right alignment */}
        <div className="w-full flex justify-end items-center min-h-[24px]">
          {footerRight}
        </div>
      </div>
    </div>
  );
}
