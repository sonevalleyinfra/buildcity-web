import { Link } from "react-router-dom";
import { ChevronRightIcon } from "../ui/Icons";
import { RIBS } from "./ribs";

/**
 * The way into a mart from the category and search pages.
 * Wider screens: what it is on the left, a slice of its live board on the right.
 * Phones: one compact card, with the `primary` column's values as a row of chips.
 * columns: [{ key, label, head }], rows: [{ id, mark(className), name, note, values: { [key]: text } }].
 * Any mart can use it; MartCard fills it in for TMT.
 */
export default function MartEntryCard({ to, title, pitch, shortPitch, action, boardLabel, chipsLabel, columns = [], primary, rows = [], more, moreShort, testId }) {
  const cell = (key) => `w-14 shrink-0 text-center ${key === primary ? "" : "hidden lg:block"}`;
  return (
    <Link
      to={to} data-testid={testId} aria-label={`${title}. ${pitch}`}
      className="group relative block overflow-hidden rounded-2xl bg-navy-950 text-white transition-colors hover:bg-[#131c31] active:scale-[0.995]"
    >
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-brand-500" style={RIBS} />

      {/* Phones */}
      <div className="p-4 pl-5 md:hidden">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold leading-tight tracking-tight">{title}</h2>
            <p className="mt-0.5 text-[13px] leading-snug text-slate-300 tabular-nums">{shortPitch || pitch}</p>
          </div>
          <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-300" />
        </div>
        {rows.length > 0 && (
          <div className="mt-3 border-t border-white/10 pt-2.5">
            <p className="text-xs leading-tight text-slate-400 tabular-nums">{chipsLabel}</p>
            <ul className="mt-1.5 flex items-center gap-1 min-[360px]:gap-1.5">
              {rows.map((row) => (
                <li key={row.id} className="flex items-center gap-1.5 rounded-full bg-white/[0.08] py-1 pl-1 pr-2 ring-1 min-[360px]:pr-2.5 ring-inset ring-white/10">
                  {row.mark("h-6 w-6 ring-0")}
                  <span className="text-sm font-semibold leading-none tabular-nums">{row.values[primary]}</span>
                </li>
              ))}
              {moreShort && <li className="hidden whitespace-nowrap pl-1 text-[13px] font-medium text-slate-400 tabular-nums min-[360px]:block">{moreShort}</li>}
            </ul>
          </div>
        )}
      </div>

      {/* Tablets and desktops */}
      <div className="hidden gap-8 p-6 pl-8 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] md:items-center lg:grid-cols-[minmax(0,1fr)_minmax(0,33rem)] lg:p-7 lg:pl-9">
        <div className="min-w-0">
          <h2 className="text-[28px] font-semibold leading-tight tracking-tight">{title}</h2>
          <p className="mt-1.5 max-w-[42ch] text-[15px] leading-relaxed text-slate-300 tabular-nums">{pitch}</p>
          <span className="mt-4 inline-flex h-11 items-center rounded-xl bg-white px-5 text-sm font-semibold text-navy-950 transition-colors group-hover:bg-brand-100">{action}</span>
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
                  {row.mark("h-9 w-9 ring-0")}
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
            {more && <p className="px-2.5 pb-1.5 pt-2 text-[13px] text-slate-400 tabular-nums">{more}</p>}
          </div>
        )}
      </div>
    </Link>
  );
}
