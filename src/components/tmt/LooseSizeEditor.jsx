import { useState } from "react";
import { CloseIcon, PlusIcon } from "../ui/Icons";
import { LOOSE_SIZES, NO_SIZE } from "../../utils/steelPricing";

const inputCls =
  "w-full min-h-[40px] bg-white text-sm border border-slate-200 rounded-lg px-2.5 outline-none focus:border-brand-500 font-semibold tabular-nums text-navy-950";

// Admin's setup of a loose material sold by the CFT: one rate (sand, stone dust) or a rate per size (gitti),
// and the lowest minimum order a vendor may set (docs/rules.md 7.1)
export default function LooseSizeEditor({ value, onChange }) {
  const [custom, setCustom] = useState("");
  const { sizes } = value;
  const oneRate = sizes.length === 1 && Number(sizes[0].mm) === NO_SIZE;
  const unused = LOOSE_SIZES.filter((mm) => !sizes.some((s) => Number(s.mm) === mm));

  const setSize = (mm, patch) => onChange({ ...value, sizes: sizes.map((s) => (s.mm === mm ? { ...s, ...patch } : s)) });
  const addSize = (mm) => {
    if (!(mm >= 2 && mm <= 150) || sizes.some((s) => Number(s.mm) === mm)) return;
    onChange({ ...value, sizes: [...sizes, { mm, rate: "" }].sort((a, b) => a.mm - b.mm) });
  };
  const addCustom = () => {
    addSize(Number(custom));
    setCustom("");
  };
  // Switching keeps the first rate typed, so nothing is lost by trying the other mode
  const setMode = (bySize) => {
    if (bySize === !oneRate) return;
    const rate = sizes[0]?.rate ?? "";
    onChange({ ...value, sizes: bySize ? [10, 20, 40].map((mm) => ({ mm, rate })) : [{ mm: NO_SIZE, rate }] });
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4 space-y-4" data-testid="loose-size-editor">
      <div>
        <p className="text-xs font-semibold text-navy-900 mb-1">Sold loose, per CFT *</p>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" role="radiogroup" aria-label="Rates">
          {[[false, "One rate (sand, stone dust)"], [true, "A rate per size (gitti)"]].map(([bySize, label]) => (
            <button
              key={label} type="button" role="radio" aria-checked={bySize === !oneRate} onClick={() => setMode(bySize)}
              className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-colors cursor-pointer ${
                bySize === !oneRate ? "bg-white text-navy-950 shadow-xs" : "text-slate-500 hover:text-navy-950"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-slate-500 mt-1">Suggested rates only. Each vendor sets their own rate, minimum order and delivery charge.</p>
      </div>

      {oneRate ? (
        <label className="block">
          <span className="block text-xs font-semibold text-navy-900 mb-1">Suggested rate (₹ / CFT) *</span>
          <input
            type="number" inputMode="decimal" min="0" step="any" placeholder="e.g. 48" aria-label="Suggested rate per CFT"
            value={sizes[0].rate} onChange={(e) => setSize(sizes[0].mm, { rate: e.target.value })} className={inputCls}
          />
        </label>
      ) : (
        <div>
          <p className="text-xs font-semibold text-navy-900">Sizes *</p>
          <div className="grid grid-cols-[64px_1fr_36px] gap-2 text-[11px] font-semibold text-slate-500 px-0.5 pb-1 mt-1">
            <span>Size</span>
            <span>Rate ₹ / CFT</span>
            <span />
          </div>
          <div className="divide-y divide-slate-100 border-y border-slate-100">
            {sizes.map((s) => (
              <div key={s.mm} className="grid grid-cols-[64px_1fr_36px] gap-2 items-center py-2">
                <span className="text-sm font-semibold text-navy-950 tabular-nums">{s.mm} mm</span>
                <input
                  type="number" inputMode="decimal" min="0" step="any" aria-label={`${s.mm} mm suggested rate`} placeholder="e.g. 60"
                  value={s.rate} onChange={(e) => setSize(s.mm, { rate: e.target.value })} className={inputCls}
                />
                <button
                  type="button" aria-label={`Remove ${s.mm} mm`} disabled={sizes.length === 1}
                  onClick={() => onChange({ ...value, sizes: sizes.filter((x) => x.mm !== s.mm) })}
                  className="h-10 w-9 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-3">
            {unused.map((mm) => (
              <button
                key={mm} type="button" onClick={() => addSize(mm)} aria-label={`Add ${mm} mm`}
                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer tabular-nums"
              >
                <PlusIcon className="h-3 w-3" /> {mm} mm
              </button>
            ))}
            <div className="flex items-center gap-1">
              <input
                type="number" inputMode="decimal" min="2" max="150" step="any" aria-label="Other size in mm" placeholder="Other mm"
                value={custom} onChange={(e) => setCustom(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustom(); } }}
                className="w-24 min-h-[36px] text-xs border border-slate-200 rounded-lg px-2 outline-none focus:border-brand-500"
              />
              <button
                type="button" onClick={addCustom} disabled={!custom}
                className="min-h-[36px] px-2.5 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      )}

      <label className="block">
        <span className="block text-xs font-semibold text-navy-900 mb-1">Lowest minimum order a vendor may set (CFT) *</span>
        <input
          type="number" inputMode="numeric" min="1" step="1" aria-label="Lowest minimum order in CFT"
          value={value.minQty ?? ""} onChange={(e) => onChange({ ...value, minQty: e.target.value === "" ? "" : Number(e.target.value) })} className={inputCls}
        />
        <span className="block text-[11px] text-slate-500 mt-1">A tractor trolley is about 100 CFT, a dumper about 400 CFT.</span>
      </label>
    </div>
  );
}
