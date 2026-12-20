import { useId } from "react";
import BarEnd from "./BarEnd";

function Options({ legend, options, value, onChange, children, className = "" }) {
  const name = useId();
  return (
    <fieldset className={`min-w-0 ${className}`}>
      <legend className="mb-2 text-sm font-medium text-slate-700">{legend}</legend>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 pt-0.5 no-scrollbar lg:mx-0 lg:flex-wrap lg:px-0">
        {options.map((o) => (
          <label key={o.value} className="relative shrink-0 cursor-pointer">
            <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} className="peer sr-only" />
            <span className="block rounded-xl bg-white text-slate-700 ring-1 ring-slate-200 transition-colors hover:bg-slate-50 active:scale-[0.97] peer-checked:bg-navy-950 peer-checked:text-white peer-checked:ring-navy-950 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-500">
              {children ? children(o, o.value === value) : <span className="flex h-11 items-center px-4 text-sm font-semibold">{o.label}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** "What do you need?": grade, and on phones the thickness. The desktop board shows every thickness at once. */
export default function SpecPicker({ grades, grade, onGrade, sizes, mm, onSize }) {
  return (
    <div className="space-y-4">
      {grades.length > 1 && (
        <Options
          legend="Grade" value={grade || ""} onChange={onGrade}
          options={[{ value: "", label: "All" }, ...grades.map((g) => ({ value: g, label: g }))]}
        />
      )}
      <Options legend="Thickness" value={mm} onChange={onSize} options={sizes.map((s) => ({ value: s }))} className="lg:hidden">
        {(o, active) => (
          <span className="flex h-[72px] w-[60px] flex-col items-center justify-end gap-1.5 pb-2">
            <span className="flex flex-1 items-end"><BarEnd mm={o.value} active={active} /></span>
            <span className="text-[13px] font-semibold tabular-nums">{o.value} mm</span>
          </span>
        )}
      </Options>
    </div>
  );
}
