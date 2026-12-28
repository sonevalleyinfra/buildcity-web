import { useId } from "react";

/**
 * One choice out of a few, as chips. Arrow keys move between them.
 * options: [{ value, label, note, art, good, disabled }]; note is the line under the label (good: in green), art a small drawing.
 * row: the chips stay on one line that scrolls on phones; otherwise they share a grid of two. compact: labels only, a little lower.
 */
export default function Choices({ legend, hint, options, value, onChange, row = false, compact = false }) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 flex w-full items-baseline justify-between gap-3">
        <span className="text-[15px] font-semibold text-navy-950">{legend}</span>
        {hint && <span className="text-[13px] text-slate-600 tabular-nums">{hint}</span>}
      </legend>
      <div className={row ? "no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 sm:-mx-0.5 sm:flex-wrap sm:px-0.5" : "grid grid-cols-2 gap-2"}>
        {options.map((o) => (
          <label key={String(o.value)} className={`relative block ${row ? "shrink-0" : "min-w-0"}`}>
            <input
              type="radio" name={name} checked={o.value === value} disabled={o.disabled} onChange={() => onChange(o.value)}
              className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
            />
            <span
              className={`flex h-full select-none rounded-xl bg-cement-100 text-navy-950 transition-colors peer-hover:bg-cement-200 peer-checked:bg-navy-950 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-600 peer-disabled:bg-cement-50 peer-disabled:text-slate-400 peer-disabled:line-through ${
                o.art ? "min-w-[66px] flex-col items-center justify-end px-2 pb-2 pt-2.5" : `${compact ? "min-h-11 px-4" : "min-h-14 px-3.5"} flex-col justify-center py-2`
              }`}
            >
              {o.art && <span className="mb-1.5 flex h-9 items-end">{o.art(o.value === value)}</span>}
              <span className="flex w-full items-baseline justify-between gap-2 whitespace-nowrap text-[15px] font-semibold leading-tight tabular-nums">
                <span className={o.art ? "mx-auto" : ""}>{o.label}</span>
                {o.price && <span>{o.price}</span>}
              </span>
              {o.note && (
                <span className={`mt-0.5 block whitespace-nowrap text-xs tabular-nums ${o.disabled ? "" : o.value === value ? (o.good ? "text-emerald-300" : "text-slate-300") : o.good ? "font-medium text-emerald-700" : "text-slate-600"}`}>
                  {o.note}
                </span>
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
