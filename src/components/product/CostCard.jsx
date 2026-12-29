import { PlusIcon } from "../ui/Icons";

/**
 * What a TMT or sand order costs, line by line, and what would make it cheaper.
 * rows: [{ label, value, good }]; total: { label, value }; nudges: [{ key, add, text }], each adds to the quantity when tapped.
 */
export default function CostCard({ rows, total, nudges, onNudge, testId }) {
  return (
    <div className="rounded-2xl bg-cement-50 p-4 text-sm" data-testid={testId}>
      <dl className="space-y-2 text-slate-600 tabular-nums">
        {rows.map((row) => (
          <div key={row.label} className={`flex justify-between gap-3 ${row.good ? "text-emerald-700" : ""}`}>
            <dt>{row.label}</dt>
            <dd className={`shrink-0 font-medium ${row.good ? "" : "text-navy-950"}`}>{row.value}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t border-cement-200 pt-2 text-base font-semibold text-navy-950">
          <dt>{total.label}</dt>
          <dd>{total.value}</dd>
        </div>
      </dl>
      {nudges.length > 0 && (
        <div className="mt-3 space-y-2">
          {nudges.map((n) => (
            <button
              key={n.key} type="button" onClick={() => onNudge(n)}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl bg-white px-3 py-2 text-left text-[13px] leading-snug text-navy-950 ring-1 ring-cement-200 transition-colors hover:bg-brand-50 tabular-nums"
            >
              <PlusIcon className="h-4 w-4 shrink-0 text-brand-700" strokeWidth={2.4} />
              <span>Add <strong className="font-semibold">{n.amount}</strong> more {n.text}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
