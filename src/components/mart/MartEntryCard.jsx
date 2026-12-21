import { Link } from "react-router-dom";
import { RIBS } from "./ribs";

/**
 * The way into a mart from the home page: what it is on the left, a slice of its live board on the right.
 * columns: [{ key, label, head }], rows: [{ id, mark, name, note, values: { [key]: text } }].
 * Phones show only the `primary` column. Any mart can use it; MartCard fills it in for TMT.
 */
const ACTION = "h-11 items-center rounded-xl bg-white px-5 text-sm font-semibold text-navy-950 transition-colors group-hover:bg-brand-100";

export default function MartEntryCard({ to, title, pitch, action, boardLabel, columns = [], primary, rows = [], more, testId }) {
  const cell = (key) => `w-14 shrink-0 text-center ${key === primary ? "" : "hidden lg:block"}`;
  return (
    <Link
      to={to} data-testid={testId} aria-label={`${title}. ${pitch}`}
      className="group relative block overflow-hidden rounded-2xl bg-navy-950 text-white transition-colors hover:bg-[#131c31] active:scale-[0.995]"
    >
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-brand-500" style={RIBS} />
      <div className="grid gap-5 p-5 pl-6 sm:p-6 sm:pl-8 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] md:items-center md:gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,33rem)] lg:p-7 lg:pl-9">
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold leading-tight tracking-tight sm:text-[28px]">{title}</h2>
          <p className="mt-1.5 max-w-[42ch] text-sm leading-relaxed text-slate-300 tabular-nums sm:text-[15px]">{pitch}</p>
          {/* On phones the button sits under the board, so the card stays short */}
          <span className={`${ACTION} mt-4 ${rows.length > 0 ? "hidden md:inline-flex" : "inline-flex"}`}>{action}</span>
        </div>

        {rows.length > 0 && (
          <div className="min-w-0 rounded-xl bg-white/[0.06] p-1.5 ring-1 ring-inset ring-white/10">
            <div className="flex items-end gap-3 px-2.5 pb-1.5 pt-1.5 text-[13px] text-slate-400 tabular-nums">
              <span className="min-w-0 flex-1">{boardLabel}</span>
              {columns.map((c) => (
                <span key={c.key} className={`${cell(c.key)} flex-col items-center gap-1 ${c.key === primary ? "flex" : "lg:flex"}`}>
                  {c.head}
                  {c.label}
                </span>
              ))}
            </div>
            <ul className="divide-y divide-white/[0.07]">
              {rows.map((row) => (
                <li key={row.id} className="flex items-center gap-3 px-2.5 py-2">
                  {row.mark}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium leading-tight">{row.name}</span>
                    {row.note && <span className="block text-xs font-medium leading-tight text-emerald-300">{row.note}</span>}
                  </span>
                  {columns.map((c) => (
                    <span key={c.key} className={`${cell(c.key)} text-base font-semibold leading-none tabular-nums ${row.values[c.key] ? "" : "text-slate-500"}`}>
                      {row.values[c.key] || "–"}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between gap-3 px-2.5 pb-1.5 pt-2 md:pb-1.5">
              <p className="min-w-0 text-[13px] text-slate-400 tabular-nums">{more}</p>
              <span className={`${ACTION} inline-flex shrink-0 md:hidden`}>{action}</span>
            </div>
          </div>
        )}
      </div>
    </Link>
  );
}
