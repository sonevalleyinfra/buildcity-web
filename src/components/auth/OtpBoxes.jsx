import { useState } from "react";

const LENGTH = 6;

/**
 * Six boxes drawn over one real text field, so paste, SMS autofill and screen readers work as in any other field.
 * `invalid` colours the boxes and shakes them.
 */
export default function OtpBoxes({ inputRef, value, onChange, invalid, disabled, ...props }) {
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, LENGTH - 1);
  return (
    <div className={`relative ${invalid ? "otp-shake" : ""}`}>
      <div aria-hidden="true" className="grid grid-cols-6 gap-2 sm:gap-2.5">
        {Array.from({ length: LENGTH }, (_, i) => (
          <span
            key={i}
            className={`flex h-14 items-center justify-center rounded-xl border text-xl font-semibold tabular-nums text-navy-950 transition-[border-color,box-shadow,background-color] duration-150 ${
              invalid
                ? "border-rose-300 bg-rose-50"
                : focused && i === active
                ? "border-brand-500 bg-white ring-4 ring-brand-500/10"
                : value[i]
                ? "border-slate-300 bg-white"
                : "border-slate-200 bg-slate-50"
            }`}
          >
            {value[i] ? <span className="otp-digit">{value[i]}</span> : focused && i === active && <span className="otp-caret h-6 w-0.5 rounded-full bg-brand-500" />}
          </span>
        ))}
      </div>
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={LENGTH}
        value={value}
        readOnly={disabled}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, LENGTH))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSelect={(e) => e.target.setSelectionRange(value.length, value.length)}
        className="absolute inset-0 h-full w-full cursor-text bg-transparent text-base text-transparent caret-transparent outline-none selection:bg-transparent placeholder:text-transparent"
        {...props}
      />
    </div>
  );
}
