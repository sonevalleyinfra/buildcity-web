import { useEffect, useState } from "react";
import { MinusIcon, PlusIcon } from "./Icons";

// Quantity of an ordinary product: minus and plus, or type the number (500 bricks is not 500 taps).
// max is what the shop has; the typed number is brought into range when the field is left.
export default function QtyStepper({ value, max = 10000, disabled = false, label = "Quantity", size = "md", onChange }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);

  const limit = Math.max(1, Math.min(10000, Math.floor(max)));
  const commit = (raw) => {
    const next = Math.min(limit, Math.max(1, Math.floor(Number(raw)) || value));
    setText(String(next));
    if (next !== value) onChange(next);
  };
  const button = `flex ${size === "sm" ? "h-9 w-9" : "h-11 w-11"} items-center justify-center text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed`;

  return (
    <div className="flex items-center rounded-xl bg-white ring-1 ring-slate-200 focus-within:ring-2 focus-within:ring-brand-500 shrink-0">
      <button type="button" disabled={value <= 1} onClick={() => commit(value - 1)} aria-label="Decrease quantity" className={`${button} rounded-l-xl`}>
        <MinusIcon className="h-4 w-4" strokeWidth={2.2} />
      </button>
      <input
        type="text"
        inputMode="numeric"
        aria-label={label}
        disabled={disabled}
        value={text}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 5))}
        onBlur={() => commit(text)}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className="w-14 bg-transparent text-center text-sm font-semibold text-navy-950 tabular-nums outline-none disabled:opacity-40"
      />
      <button type="button" disabled={disabled || value >= limit} onClick={() => commit(value + 1)} aria-label="Increase quantity" className={`${button} rounded-r-xl`}>
        <PlusIcon className="h-4 w-4" strokeWidth={2.2} />
      </button>
    </div>
  );
}
