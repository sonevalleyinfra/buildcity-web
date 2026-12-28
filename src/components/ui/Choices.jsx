import { useId } from "react";

const LAYOUT = {
  grid: "grid grid-cols-2 gap-2",
  row: "no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 sm:-mx-0.5 sm:flex-wrap sm:px-0.5",
  wrap: "flex flex-wrap gap-2",
};

/**
 * One choice out of a few, as chips. Arrow keys move between them. multiple: any number of them, and value is a list.
 * options: [{ value, label, note, art, good, disabled }]; note is the line under the label (good: in green), art a small drawing.
 * layout: "grid" of two; "row", one line that scrolls on phones; "wrap", as many to a line as fit. compact: labels only, a little lower.
 * name and error: for useCheckedForm, which puts the focus here when nothing was chosen.
 */
export default function Choices({ legend, hint, options, value, onChange, layout = "grid", compact = false, multiple = false, name, error }) {
  const id = useId();
  const isOn = (o) => (multiple ? value.includes(o.value) : o.value === value);
  const pick = (o) => onChange(!multiple ? o.value : isOn(o) ? value.filter((v) => v !== o.value) : [...value, o.value]);
  return (
    <fieldset name={name} tabIndex={name ? -1 : undefined} aria-describedby={error ? `${id}-error` : undefined} className="min-w-0 outline-none">
      <legend className="mb-2 flex w-full items-baseline justify-between gap-3">
        <span className="text-[15px] font-semibold text-navy-950">{legend}</span>
        {hint && <span className="text-[13px] text-slate-600 tabular-nums">{hint}</span>}
      </legend>
      <div className={LAYOUT[layout]}>
        {options.map((o) => (
          <label key={String(o.value)} className={`relative block ${layout === "row" ? "shrink-0" : "min-w-0"}`}>
            <input
              type={multiple ? "checkbox" : "radio"} name={id} checked={isOn(o)} disabled={o.disabled} onChange={() => pick(o)}
              className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
            />
            <span
              className={`flex h-full select-none rounded-xl bg-cement-100 text-navy-950 transition-colors peer-checked:bg-navy-950 peer-[:hover:not(:checked,:disabled)]:bg-cement-200 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-600 peer-disabled:bg-cement-50 peer-disabled:text-slate-400 peer-disabled:line-through ${
                o.art ? "min-w-[58px] flex-col items-center justify-end px-1.5 pb-2 pt-2.5" : `${compact ? "min-h-11 px-4" : "min-h-14 px-3.5"} flex-col justify-center py-2`
              }`}
            >
              {o.art && <span className="mb-1.5 flex h-9 items-end">{o.art(isOn(o))}</span>}
              <span className={`flex w-full items-baseline justify-between gap-2 whitespace-nowrap font-semibold leading-tight tabular-nums ${o.art ? "text-sm" : "text-[15px]"}`}>
                <span className={o.art ? "mx-auto" : ""}>{o.label}</span>
                {o.price && <span>{o.price}</span>}
              </span>
              {o.note && (
                <span className={`mt-0.5 block whitespace-nowrap text-xs tabular-nums ${o.disabled ? "" : isOn(o) ? (o.good ? "text-emerald-300" : "text-slate-300") : o.good ? "font-medium text-emerald-700" : "text-slate-600"}`}>
                  {o.note}
                </span>
              )}
            </span>
          </label>
        ))}
      </div>
      {error && <p id={`${id}-error`} role="alert" className="mt-2 text-[13px] font-medium text-rose-700">{error}</p>}
    </fieldset>
  );
}
