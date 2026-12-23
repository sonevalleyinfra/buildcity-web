// Number field with a ₹ prefix or a unit suffix, shared by the vendor rate forms
const inputCls =
  "h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 text-base sm:text-sm font-medium tabular-nums text-slate-900 outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10 disabled:bg-slate-50 disabled:text-slate-400";

export default function NumberInput({ label, prefix, suffix, className = "", ...props }) {
  return (
    <span className={`relative block min-w-0 ${className}`}>
      {prefix && <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-slate-400">{prefix}</span>}
      <input
        type="number" inputMode="decimal" min="0" step="any" aria-label={label}
        className={`${inputCls} ${prefix ? "pl-6" : ""} ${suffix ? "pr-9" : ""}`}
        {...props}
      />
      {suffix && <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-sm text-slate-400">{suffix}</span>}
    </span>
  );
}
