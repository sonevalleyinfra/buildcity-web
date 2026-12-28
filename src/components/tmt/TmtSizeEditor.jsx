import { useState } from "react";
import { CloseIcon, PlusIcon } from "../ui/Icons";
import { STANDARD_SIZES, DEFAULT_BAR_LENGTH_M, isLoose, round2, standardBarKg } from "../../utils/steelPricing";
import { newSize } from "./tmtDraft";
import LooseSizeEditor from "./LooseSizeEditor";

const inputCls =
  "w-full min-h-[40px] bg-white text-sm border border-slate-200 rounded-lg px-2.5 outline-none focus:border-brand-500 font-semibold tabular-nums text-navy-950";

// Admin's setup of a product priced by size: TMT by thickness, or sand and gitti by the CFT
export default function TmtSizeEditor(props) {
  return isLoose(props.value) ? <LooseSizeEditor value={props.value} onChange={props.onChange} /> : <SteelSizeEditor {...props} />;
}

// Admin's list of thicknesses for one TMT brand: how it is sold, what each bar weighs and the suggested rate
function SteelSizeEditor({ value, onChange, sellByLocked = false }) {
  const [custom, setCustom] = useState("");
  const { sellBy, sizes } = value;
  const lengthM = Number(value.barLengthM) || DEFAULT_BAR_LENGTH_M;
  const perKg = sellBy !== "PIECE";
  const unused = STANDARD_SIZES.filter((mm) => !sizes.some((s) => Number(s.mm) === mm));

  const setSize = (mm, patch) => onChange({ ...value, sizes: sizes.map((s) => (s.mm === mm ? { ...s, ...patch } : s)) });
  const addSize = (mm) => {
    if (!(mm > 0 && mm <= 60) || sizes.some((s) => Number(s.mm) === mm)) return;
    onChange({ ...value, sizes: [...sizes, newSize(mm, lengthM)].sort((a, b) => a.mm - b.mm) });
  };
  const setLength = (raw) => {
    const next = Number(raw);
    // Weights the admin typed by hand stay; standard ones follow the new length
    const nextSizes = next > 0
      ? sizes.map((s) => (Number(s.kgPerBar) === standardBarKg(s.mm, lengthM) ? { ...s, kgPerBar: standardBarKg(s.mm, next) } : s))
      : sizes;
    onChange({ ...value, barLengthM: raw, sizes: nextSizes });
  };
  const addCustom = () => {
    addSize(Number(custom));
    setCustom("");
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4 space-y-4" data-testid="tmt-size-editor">
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-3">
        <div>
          <p className="text-xs font-semibold text-navy-900 mb-1">Sold by *</p>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" role="radiogroup" aria-label="Sold by">
            {[["KG", "Per kg"], ["PIECE", "Per bar (piece)"]].map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={sellBy === key}
                disabled={sellByLocked && sellBy !== key}
                onClick={() => onChange({ ...value, sellBy: key })}
                className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
                  sellBy === key ? "bg-white text-navy-950 shadow-xs" : "text-slate-500 hover:text-navy-950"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {sellByLocked && (
            <p className="text-[11px] text-slate-500 mt-1">Vendors already sell this product, so this can't be changed.</p>
          )}
        </div>
        <label className="block">
          <span className="block text-xs font-semibold text-navy-900 mb-1">Bar length (metres)</span>
          <input
            type="number" inputMode="decimal" min="1" max="30" step="any" value={value.barLengthM}
            onChange={(e) => setLength(e.target.value)} className={inputCls}
          />
        </label>
      </div>

      <div>
        <p className="text-xs font-semibold text-navy-900">Thicknesses this brand makes *</p>
        <p className="text-[11px] text-slate-500 mb-2">
          Suggested rates only. Each vendor sets their own. Bar weights start from the IS 1786 standard; change them if the brand's chart differs.
        </p>
        <div className="grid grid-cols-[52px_1fr_1fr_36px] gap-2 text-[11px] font-semibold text-slate-500 px-0.5 pb-1">
          <span>Size</span>
          <span>1 bar weighs (kg)</span>
          <span>{perKg ? "Rate ₹ / kg" : "Rate ₹ / bar"}</span>
          <span />
        </div>
        <div className="divide-y divide-slate-100 border-y border-slate-100">
          {sizes.map((s) => {
            const rate = Number(s.rate);
            const kg = Number(s.kgPerBar);
            const other = rate > 0 && kg > 0 ? (perKg ? `₹${Math.round(rate * kg).toLocaleString("en-IN")} a bar` : `₹${round2(rate / kg)} a kg`) : "";
            return (
              <div key={s.mm} className="grid grid-cols-[52px_1fr_1fr_36px] gap-2 items-start py-2">
                <span className="min-h-[40px] flex items-center text-sm font-semibold text-navy-950 tabular-nums">{s.mm} mm</span>
                <input
                  type="number" inputMode="decimal" min="0" step="any" aria-label={`${s.mm} mm bar weight in kg`}
                  value={s.kgPerBar} onChange={(e) => setSize(s.mm, { kgPerBar: e.target.value })} className={inputCls}
                />
                <div>
                  <input
                    type="number" inputMode="decimal" min="0" step="any" aria-label={`${s.mm} mm suggested rate`}
                    placeholder={perKg ? "e.g. 64" : "e.g. 680"}
                    value={s.rate} onChange={(e) => setSize(s.mm, { rate: e.target.value })} className={inputCls}
                  />
                  {other && <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">= {other}</p>}
                </div>
                <button
                  type="button" aria-label={`Remove ${s.mm} mm`}
                  onClick={() => onChange({ ...value, sizes: sizes.filter((x) => x.mm !== s.mm) })}
                  className="h-10 w-9 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              </div>
            );
          })}
          {sizes.length === 0 && <p className="py-3 text-xs text-slate-500">No thickness added yet. Pick one below.</p>}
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
              type="number" inputMode="decimal" min="1" max="60" step="any" aria-label="Other thickness in mm" placeholder="Other mm"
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
    </div>
  );
}
