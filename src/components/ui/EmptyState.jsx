import { Link } from "react-router-dom";

// Calm empty/zero-result block: icon in a soft circle, one line of title, one of help, one action.
// children: anything extra to offer, shown between the help and the action.
export default function EmptyState({ icon: Icon, title, description, actionLabel, actionTo, onAction, className = "", children }) {
  const actionClass =
    "mt-6 inline-flex h-12 items-center justify-center rounded-xl bg-brand-600 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-brand-700 active:scale-[0.98]";
  return (
    <div className={`bc-rise-in flex flex-col items-center px-6 py-14 text-center ${className}`}>
      {Icon && (
        <span className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-cement-100 text-navy-950">
          <Icon className="h-7 w-7" />
        </span>
      )}
      <h2 className="display text-[26px] text-navy-950">{title}</h2>
      {description && <p className="mt-2 max-w-sm text-pretty text-[15px] leading-snug text-slate-600">{description}</p>}
      {children}
      {actionLabel && actionTo && (
        <Link to={actionTo} className={actionClass}>
          {actionLabel}
        </Link>
      )}
      {actionLabel && !actionTo && onAction && (
        <button type="button" onClick={onAction} className={actionClass}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
