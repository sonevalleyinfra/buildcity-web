import { useId, useState } from "react";
import { BOX, INPUT, cleanNumber } from "./numberBox";

/** A size in square feet. onChange gets a number, or "" for an empty box. */
export default function AreaField({ label, value, problem, hint, onChange }) {
  const id = useId();
  const [text, setText] = useState(value === "" || value === undefined ? "" : String(value));
  return (
    <div className="min-w-0">
      <label htmlFor={`${id}-input`} className="mb-1.5 block text-sm font-medium text-slate-700">{label}</label>
      <span className={`${BOX} max-w-[15rem] pl-3 pr-3 ${problem ? "ring-rose-500" : ""}`}>
        <input
          id={`${id}-input`} type="text" inputMode="numeric" autoComplete="off" value={text} placeholder="0" onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const next = cleanNumber(e.target.value, true);
            setText(next);
            onChange(next === "" ? "" : Number(next));
          }}
          aria-invalid={Boolean(problem)} aria-describedby={problem || hint ? id : undefined} className={INPUT}
        />
        <span aria-hidden="true" className="whitespace-nowrap pl-1 text-sm text-slate-500">sq ft</span>
      </span>
      {(problem || hint) && <p id={id} className={`mt-1 text-xs ${problem ? "text-rose-700" : "text-slate-500"}`}>{problem || hint}</p>}
    </div>
  );
}
