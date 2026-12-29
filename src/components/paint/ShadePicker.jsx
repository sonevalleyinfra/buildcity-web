import { useEffect, useMemo, useRef, useState } from "react";
import { PURE_WHITE_SHADE, SHADE_FAMILIES, SHADE_TIER_LABELS, shadesForScope } from "../../data/paintShades";

const ChevronDownIcon = ({ className = "" }) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M5 7.5 10 12.5 15 7.5" />
  </svg>
);

const SearchIcon = ({ className = "" }) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
    <circle cx="9" cy="9" r="5.5" />
    <path strokeLinecap="round" d="m13.2 13.2 3.3 3.3" />
  </svg>
);

const CloseIcon = ({ className = "" }) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
    <path strokeLinecap="round" d="M5 5 15 15M15 5 5 15" />
  </svg>
);

const TIER_BADGE = {
  white: "bg-slate-100 text-slate-700",
  light: "bg-sky-50 text-sky-700",
  medium: "bg-amber-50 text-amber-800",
  dark: "bg-rose-50 text-rose-700",
};

export default function ShadePicker({ value, onChange, shadeRates = null, scope = "both" }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [family, setFamily] = useState("All");
  const [customTier, setCustomTier] = useState("medium");
  const wrapRef = useRef(null);

  const selected = value || PURE_WHITE_SHADE;

  useEffect(() => {
    if (!open) return undefined;
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  const scopedShades = useMemo(() => shadesForScope(scope), [scope]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedShades.filter((s) => {
      if (family !== "All" && s.family !== family) return false;
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.brand.toLowerCase().includes(q)
      );
    });
  }, [family, query, scopedShades]);

  const extraLabel = (tier) => {
    if (tier === "white" || !shadeRates) return "";
    const rate = Number(shadeRates[tier]) || 0;
    return rate > 0 ? `+₹${rate}/L` : "";
  };

  const selectShade = (shade) => {
    onChange(shade);
    setOpen(false);
  };

  const applyCustomCode = () => {
    const clean = query.trim();
    if (!clean) return;
    selectShade({
      code: clean.toUpperCase(),
      name: "Custom Shade",
      hex: "#CBD5E1",
      tier: customTier,
      family: "All",
      brand: "Custom",
    });
  };

  return (
    <div ref={wrapRef} className="relative" data-testid="shade-picker">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[15px] font-semibold text-navy-950">
          Colour / Shade{scope === "interior" ? " (Interior)" : scope === "exterior" ? " (Exterior)" : ""}
        </span>
        <span className="text-xs text-slate-500">
          {selected.tier === "white" ? "Base White" : SHADE_TIER_LABELS[selected.tier]}
          {extraLabel(selected.tier) ? ` (${extraLabel(selected.tier)})` : ""}
        </span>
      </div>

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex h-12 w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 text-left transition-colors hover:border-slate-300 focus:border-brand-500 focus:outline-none"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span
            className="h-6 w-6 shrink-0 rounded-full border border-slate-300 shadow-inner"
            style={{ backgroundColor: selected.hex }}
          />
          <span className="truncate text-sm font-semibold text-navy-950">
            {selected.code === "0001" ? selected.name : `${selected.code} - ${selected.name}`}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${TIER_BADGE[selected.tier]}`}>
            {SHADE_TIER_LABELS[selected.tier]}
          </span>
          <ChevronDownIcon className={`h-4 w-4 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-30 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="border-b border-slate-100 p-3 space-y-2.5">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search code or name (e.g. NN 9000, Thiksey, Alpine)..."
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-8 text-sm text-navy-950 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none"
                autoFocus
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
              {SHADE_FAMILIES.map((f) => {
                const active = family === f;
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFamily(f)}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                      active ? "bg-navy-950 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {f}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
            {filtered.map((s) => {
              const isSelected = selected.code === s.code;
              const extra = extraLabel(s.tier);
              return (
                <button
                  key={`${s.code}-${s.name}`}
                  type="button"
                  onClick={() => selectShade(s)}
                  className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50 ${
                    isSelected ? "bg-brand-50/60" : ""
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span
                      className="h-6 w-6 shrink-0 rounded-full border border-slate-300"
                      style={{ backgroundColor: s.hex }}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-navy-950">
                        {s.code === "0001" ? s.name : `${s.code} - ${s.name}`}
                      </span>
                      <span className="block text-[11px] text-slate-500">
                        {s.brand} · {s.family}
                      </span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {extra && <span className="text-xs font-semibold text-navy-950 tabular-nums">{extra}</span>}
                    <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${TIER_BADGE[s.tier]}`}>
                      {SHADE_TIER_LABELS[s.tier]}
                    </span>
                  </span>
                </button>
              );
            })}

            {filtered.length === 0 && query.trim() && (
              <div className="space-y-2.5 p-3.5">
                <p className="text-xs text-slate-600">
                  Shade <span className="font-semibold text-navy-950">{query.trim()}</span> list me nahi mila — custom code use karein:
                </p>
                <div className="flex items-center gap-2">
                  {["light", "medium", "dark"].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setCustomTier(t)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize ${
                        customTier === t ? "bg-navy-950 text-white" : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {t} {extraLabel(t)}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={applyCustomCode}
                    className="ml-auto rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                  >
                    Use Code
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
