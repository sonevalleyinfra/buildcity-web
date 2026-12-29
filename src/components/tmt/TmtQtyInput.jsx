import { useEffect, useState } from "react";
import { MinusIcon, PlusIcon } from "../ui/Icons";

/** Typed quantity in kg, bars or CFT. An empty or zero box falls back to the last good quantity when you leave it. */
export default function TmtQtyInput({ value, max, perKg, label, onChange, disabled = false, size = "md", unit = perKg ? "kg" : "bars" }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);

  const step = perKg ? 50 : 1;
  const top = Math.max(1, max);
  const commit = (raw) => {
    const n = Math.floor(Number(raw));
    if (n >= 1) onChange(Math.min(n, top));
  };
  const box = size === "sm" ? "h-10 w-10" : "h-11 w-11";
  const button = `${box} flex shrink-0 items-center justify-center text-navy-950 hover:bg-cement-100 transition-colors cursor-pointer disabled:text-slate-400 disabled:hover:bg-transparent disabled:cursor-not-allowed`;

  return (
    <div className="inline-flex items-center rounded-xl bg-white ring-1 ring-cement-200 focus-within:ring-2 focus-within:ring-brand-500">
      <button
        type="button" disabled={disabled || value <= 1} onClick={() => onChange(Math.max(1, value - step))}
        aria-label={`Decrease ${label}`} className={`${button} rounded-l-xl`}
      >
        <MinusIcon className="h-4 w-4" strokeWidth={2.2} />
      </button>
      <input
        type="text" inputMode="numeric" aria-label={label} value={text} disabled={disabled}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
          setText(digits);
          commit(digits);
        }}
        onBlur={() => setText(String(value))}
        className={`${size === "sm" ? "h-10 w-13" : "h-11 w-20"} bg-transparent text-center text-base sm:text-[15px] font-semibold text-navy-950 tabular-nums outline-none`}
      />
      <span className="pr-1 text-sm text-slate-600">{unit}</span>
      <button
        type="button" disabled={disabled || value >= top} onClick={() => onChange(Math.min(top, value + step))}
        aria-label={`Increase ${label}`} className={`${button} rounded-r-xl`}
      >
        <PlusIcon className="h-4 w-4" strokeWidth={2.2} />
      </button>
    </div>
  );
}
