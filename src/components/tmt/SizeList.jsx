import { useState } from "react";
import { CloseIcon, PlusIcon } from "../ui/Icons";

const box = "h-11 w-full min-w-0 rounded-xl border border-cement-200 bg-white px-3 text-base font-medium tabular-nums text-navy-950 outline-none transition-[border-color,box-shadow] placeholder:font-normal placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10";
const chip = "inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-lg bg-cement-100 px-3 text-sm font-medium tabular-nums text-navy-950 transition-colors hover:bg-cement-200 disabled:cursor-not-allowed disabled:opacity-40";

/**
 * The sizes of a product in the admin's form, each with its numbers, and those that can still be added.
 * columns: [{ key, label, name(mm): what a screen reader says, placeholder, note(size): a line under the box }]
 * range: the smallest and the largest size that can be typed, in mm. keepsOne: the last size can't be removed.
 */
export default function SizeList({ sizes, columns, unused, range: [least, most], otherLabel, keepsOne = false, onChange, onAdd, onRemove }) {
  const [other, setOther] = useState("");
  const addOther = () => {
    const mm = Number(other);
    if (mm >= least && mm <= most && !sizes.some((s) => Number(s.mm) === mm)) onAdd(mm);
    setOther("");
  };
  const grid = columns.length > 1 ? "grid-cols-[3.25rem_minmax(0,1fr)_minmax(0,1fr)_2.5rem]" : "grid-cols-[3.25rem_minmax(0,1fr)_2.5rem]";
  return (
    <div>
      {sizes.length > 0 ? (
        <div className="divide-y divide-cement-200 border-y border-cement-200">
          <div className={`grid ${grid} gap-2 py-2 text-[13px] text-slate-600`}>
            <span>Size</span>
            {columns.map((c) => <span key={c.key}>{c.label}</span>)}
          </div>
          {sizes.map((size) => (
            <div key={size.mm} className={`grid ${grid} items-start gap-2 py-2.5`}>
              <span className="flex h-11 items-center text-[15px] font-semibold tabular-nums text-navy-950">{size.mm} mm</span>
              {columns.map((c) => (
                <div key={c.key} className="min-w-0">
                  <input type="number" inputMode="decimal" min="0" step="any" aria-label={c.name(size.mm)} placeholder={c.placeholder} value={size[c.key]} onChange={(e) => onChange(size.mm, { [c.key]: e.target.value })} className={box} />
                  {c.note?.(size) && <p className="mt-1 text-[13px] tabular-nums text-slate-600">{c.note(size)}</p>}
                </div>
              ))}
              <button
                type="button" aria-label={`Remove ${size.mm} mm`} disabled={keepsOne && sizes.length === 1} onClick={() => onRemove(size.mm)}
                className="flex h-11 w-10 cursor-pointer items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-30"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="border-y border-cement-200 py-3 text-sm text-slate-600">No size yet. Choose one below.</p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {unused.map((mm) => <button key={mm} type="button" onClick={() => onAdd(mm)} aria-label={`Add ${mm} mm`} className={chip}><PlusIcon className="h-3.5 w-3.5" />{mm} mm</button>)}
        <span className="flex items-center gap-2">
          <input
            type="number" inputMode="decimal" min={least} max={most} step="any" aria-label={otherLabel} placeholder="Other mm" value={other} onChange={(e) => setOther(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              addOther();
            }}
            className={`${box} h-10 w-28 rounded-lg text-sm`}
          />
          <button type="button" onClick={addOther} disabled={!other} className={chip}>Add</button>
        </span>
      </div>
    </div>
  );
}
