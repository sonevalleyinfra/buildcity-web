import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import useBackCloses from "../../../components/ui/useBackCloses";
import useCoversPage from "../../../components/ui/useCoversPage";
import "../vendor.css";
import { CheckIcon, ClockIcon, CloseIcon, SearchIcon } from "./icons";
import { cx, ORDER_STATUS } from "./format";

export function StatusBadge({ status }) {
  const key = (status || "PENDING").toUpperCase();
  const cfg = ORDER_STATUS[key] || { label: status || "Pending", tone: "bg-slate-100 text-slate-600 ring-slate-500/20", dot: "bg-slate-400" };
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap", cfg.tone)}>
      {key === "DELIVERED" ? (
        <CheckIcon className="h-3 w-3" strokeWidth={2.5} />
      ) : key === "CANCELLED" ? (
        <CloseIcon className="h-3 w-3" strokeWidth={2.5} />
      ) : (
        <span className={cx("h-1.5 w-1.5 rounded-full", cfg.dot)} aria-hidden="true" />
      )}
      {cfg.label}
    </span>
  );
}

export function ApprovalBadge({ status }) {
  const base = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap";
  if (status === "PENDING_REVIEW") {
    return (
      <span className={cx(base, "bg-amber-50 text-amber-800 ring-amber-600/20")}>
        <ClockIcon className="h-3 w-3" strokeWidth={2} />
        In review
      </span>
    );
  }
  if (status === "DISABLED") {
    return <span className={cx(base, "bg-slate-100 text-slate-600 ring-slate-500/20")}>Disabled</span>;
  }
  if (status === "REJECTED") {
    return (
      <span className={cx(base, "bg-rose-50 text-rose-700 ring-rose-600/20")}>
        <CloseIcon className="h-3 w-3" strokeWidth={2.5} />
        Rejected
      </span>
    );
  }
  return (
    <span className={cx(base, "bg-emerald-50 text-emerald-700 ring-emerald-600/20")}>
      <CheckIcon className="h-3 w-3" strokeWidth={2.5} />
      Live
    </span>
  );
}

const BUTTON_VARIANTS = {
  primary: "bg-brand-600 hover:bg-brand-700 text-white active:bg-brand-700",
  dark: "bg-navy-950 text-white hover:bg-navy-900 active:bg-navy-900",
  success: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200 hover:bg-emerald-100 active:bg-emerald-100",
  secondary: "bg-white text-slate-800 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 active:bg-slate-100",
  ghost: "text-slate-600 hover:bg-slate-100 hover:text-slate-900 active:bg-slate-200",
  danger: "bg-white text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-50 active:bg-rose-100",
};

const BUTTON_SIZES = {
  sm: "h-9 px-3 text-sm gap-1.5",
  md: "h-11 px-4 text-sm gap-2",
};

export function Button({ variant = "primary", size = "md", className = "", as: As = "button", ...props }) {
  const extra = As === "button" && !props.type ? { type: "button" } : {};
  return (
    <As
      {...extra}
      {...props}
      className={cx(
        "inline-flex items-center justify-center rounded-xl font-semibold transition-[color,background-color,box-shadow,transform] duration-150 active:scale-[0.98] cursor-pointer select-none disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100",
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className
      )}
    />
  );
}

export function Card({ className = "", children, ...rest }) {
  return (
    <div className={cx("rounded-2xl border border-slate-200 bg-white", className)} {...rest}>
      {children}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex items-end justify-between gap-3 mb-5">
      <div className="min-w-0">
        <h1 className="text-xl md:text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500 truncate">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SectionTitle({ children, action }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-2 sm:px-5">
      <h2 className="text-base font-semibold tracking-tight text-slate-900">
        {children}
      </h2>
      {action}
    </div>
  );
}

export function SearchField({ value, onChange, placeholder, label }) {
  return (
    <div className="relative">
      <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label || placeholder}
        className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-10 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-[border-color,box-shadow] focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

// `dot` adds a small colour key (e.g. an order status colour) before the label
export function Chip({ active, onClick, children, count, dot }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer",
        active ? "bg-navy-950 text-white" : "bg-white text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 hover:text-slate-900"
      )}
    >
      {dot && <span className={cx("h-2 w-2 rounded-full", dot, active && "ring-2 ring-white/25")} aria-hidden="true" />}
      {children}
      {count !== undefined && (
        <span className={cx("tabular-nums text-xs", active ? "text-slate-300" : "text-slate-500")}>{count}</span>
      )}
    </button>
  );
}

export function ChipRow({ children }) {
  return <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 no-scrollbar sm:mx-0 sm:px-0">{children}</div>;
}

export function Segmented({ options, value, onChange, label }) {
  return (
    <div role="tablist" aria-label={label} className="relative grid rounded-xl bg-slate-100 p-1 sm:max-w-sm" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      <span
        aria-hidden="true"
        className="absolute inset-y-1 left-1 rounded-lg bg-white shadow-[0_1px_3px_rgba(15,23,42,0.1)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          width: `calc((100% - 0.5rem) / ${options.length})`,
          transform: `translateX(${Math.max(0, options.findIndex((o) => o.value === value)) * 100}%)`,
        }}
      />
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cx(
              "relative z-10 flex h-9 items-center justify-center gap-1.5 rounded-lg text-sm font-medium transition-colors duration-200 cursor-pointer",
              active ? "text-slate-900" : "text-slate-500 hover:text-slate-800"
            )}
          >
            {opt.label}
            {opt.count !== undefined && <span className={cx("tabular-nums text-xs", active ? "text-slate-500" : "text-slate-400")}>{opt.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function EmptyState({ icon: IconCmp, title, description, action, tone = "bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100" }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {IconCmp && (
        <div className={cx("mb-3 flex h-12 w-12 items-center justify-center rounded-2xl", tone)}>
          <IconCmp className="h-6 w-6" />
        </div>
      )}
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      {description && <p className="mt-1 max-w-xs text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ className = "h-4 w-4" }) {
  return <span className={cx("inline-block shrink-0 rounded-full border-2 border-current border-t-transparent animate-spin", className)} aria-hidden="true" />;
}

/**
 * One labelled box. prefix and suffix sit inside it ("₹", "bags"). error shows under the box and takes the place of the
 * hint. rows makes it a box for several lines; children a select.
 */
export function Field({ label, optional, prefix, suffix, hint, error, action, className = "", rows, children, ...input }) {
  const id = useId();
  const note = error || hint;
  const wired = { id, "aria-invalid": error ? true : undefined, "aria-describedby": note ? `${id}-note` : undefined, ...input };
  const text = "min-w-0 bg-transparent text-base font-medium text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400 disabled:text-slate-500";
  return (
    <div className={cx("min-w-0", className)}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
        {optional && <span className="font-normal text-slate-500"> (optional)</span>}
      </label>
      <div className="flex gap-2">
        <div
          className={cx(
            "flex min-h-12 min-w-0 flex-1 items-center rounded-xl border bg-white transition-[border-color,box-shadow] focus-within:ring-4",
            error ? "border-rose-500 focus-within:border-rose-600 focus-within:ring-rose-500/10" : "border-cement-200 focus-within:border-brand-500 focus-within:ring-brand-500/10"
          )}
        >
          {prefix && <span className="shrink-0 pl-3.5 text-base text-slate-500" aria-hidden="true">{prefix}</span>}
          {children ? (
            <select {...wired} className={cx(text, "select-arrow h-12 w-full cursor-pointer truncate rounded-xl pl-3.5")}>{children}</select>
          ) : rows ? (
            <textarea rows={rows} {...wired} className={cx(text, "w-full resize-none px-3.5 py-3 leading-snug")} />
          ) : (
            <input {...wired} className={cx(text, "h-12 w-full tabular-nums", prefix ? "pl-1.5 pr-3" : "px-3.5")} />
          )}
          {suffix && <span className="shrink-0 pr-3.5 text-sm text-slate-500" aria-hidden="true">{suffix}</span>}
        </div>
        {action}
      </div>
      {note && <p id={`${id}-note`} role={error ? "alert" : undefined} className={cx("mt-1.5 text-[13px] leading-snug", error ? "font-medium text-rose-700" : "text-slate-600")}>{note}</p>}
    </div>
  );
}

/** On or off, with what it means beside it */
export function Switch({ label, hint, checked, onChange }) {
  const id = useId();
  return (
    <label className="flex min-h-11 cursor-pointer items-start justify-between gap-4">
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold text-navy-950">{label}</span>
        {hint && <span id={`${id}-hint`} className="mt-0.5 block text-[13px] leading-snug text-slate-600">{hint}</span>}
      </span>
      <input
        type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} aria-describedby={hint ? `${id}-hint` : undefined}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative mt-0.5 h-7 w-12 shrink-0 rounded-full bg-slate-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow-[0_1px_3px_rgba(15,23,42,0.3)] after:transition-transform peer-checked:bg-emerald-600 peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-600"
      />
    </label>
  );
}

function SheetPanel({ onClose, title, subtitle, leading, footer, children, size = "md", fullHeightMobile = false, hero = false }) {
  const titleId = useId();
  const ref = useRef(null);
  useBackCloses(true, onClose);
  useCoversPage(ref);

  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  });
  // On the element itself, not through React: a sheet opened from this one is not inside it on the page
  useEffect(() => {
    const layer = ref.current;
    const onKey = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      latest.current();
    };
    layer.addEventListener("keydown", onKey);
    return () => layer.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div ref={ref} data-sheet data-vendor-app tabIndex={-1} className="fixed inset-0 z-50 flex flex-col justify-end text-slate-900 outline-none sm:items-center sm:justify-center sm:p-6">
      <div className="absolute inset-0 bg-slate-950/45 vd-scrim" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cx(
          "relative flex w-full flex-col overflow-hidden bg-white shadow-[0_32px_64px_-16px_rgba(15,23,42,0.35)] vd-sheet sm:rounded-2xl",
          fullHeightMobile ? "h-[100dvh] sm:h-auto sm:max-h-[86vh]" : "max-h-[92dvh] rounded-t-2xl sm:max-h-[86vh]",
          size === "lg" ? "sm:max-w-2xl" : "sm:max-w-md"
        )}
      >
        <div className={cx("relative flex shrink-0 items-center gap-3 overflow-hidden px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5 sm:py-4", hero ? "vd-hero text-white" : "border-b border-slate-100")}>
          {leading}
          <div className="relative min-w-0 flex-1">
            <h2 id={titleId} className={cx("line-clamp-2 text-base font-semibold leading-snug", hero ? "text-white" : "text-slate-900")}>{title}</h2>
            {subtitle && <p className={cx("truncate text-sm", hero ? "text-slate-300" : "text-slate-500")}>{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={cx(
              "relative -mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-[background-color,transform] duration-150 cursor-pointer",
              hero ? "text-slate-300 hover:bg-white/10 hover:text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            )}
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        {footer && <div className="shrink-0 border-t border-slate-100 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">{footer}</div>}
      </div>
    </div>
  );
}

/**
 * Bottom sheet on phones, centred dialog from sm: up. Escape, Back, the button and a tap outside call onClose; it may
 * return false to stay open (when it asks first). hero: the header in the storefront's navy, used for the catalogue.
 */
export function Sheet({ open = true, ...props }) {
  return open ? createPortal(<SheetPanel {...props} />, document.body) : null;
}

// Eased count-up for headline figures (jumps straight to the value under reduced motion)
function useCountUp(value, duration = 900) {
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(0);
  const currentRef = useRef(0);

  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const from = currentRef.current;
    if (reduce || from === target) {
      currentRef.current = target;
      const raf = requestAnimationFrame(() => setDisplay(target));
      return () => cancelAnimationFrame(raf);
    }
    const start = performance.now();
    let raf;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const next = Math.round(from + (target - from) * (1 - Math.pow(1 - t, 3)));
      currentRef.current = next;
      setDisplay(next);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return display;
}

export function CountUp({ value, format = (n) => n.toLocaleString("en-IN") }) {
  return <>{format(useCountUp(value))}</>;
}
