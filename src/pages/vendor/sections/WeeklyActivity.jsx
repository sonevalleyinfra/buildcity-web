import { useMemo, useState } from "react";
import { cx, inr } from "../ui/format";

const DAY_MS = 86400000;

/** Orders of the last seven days: a bar a day, today in orange. Pointing at a day or tapping it reads it out. */
export default function WeeklyActivity({ orders }) {
  const [active, setActive] = useState(null);

  const days = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const out = Array.from({ length: 7 }, (_, i) => ({ date: new Date(today.getTime() - (6 - i) * DAY_MS), count: 0, value: 0 }));
    orders.forEach((o) => {
      if ((o.status || "").toUpperCase() === "CANCELLED") return;
      const t = new Date(o.createdAt || o.date || 0);
      if (isNaN(t.getTime())) return;
      t.setHours(0, 0, 0, 0);
      const idx = Math.round((t.getTime() - out[0].date.getTime()) / DAY_MS);
      if (idx >= 0 && idx < 7) {
        out[idx].count += 1;
        out[idx].value += Number(o.totalAmount || o.total || 0) || 0;
      }
    });
    return out;
  }, [orders]);

  const max = Math.max(1, ...days.map((d) => d.count));
  const focus = active !== null ? days[active] : null;
  const count = focus ? focus.count : days.reduce((a, d) => a + d.count, 0);
  const value = focus ? focus.value : days.reduce((a, d) => a + d.value, 0);
  const dayName = (d, weekday) => d.date.toLocaleDateString("en-IN", { weekday, ...(weekday === "long" && { day: "numeric", month: "short" }) });

  return (
    <div>
      <h2 className="text-base font-semibold text-navy-950">{focus ? dayName(focus, "long") : "Last 7 days"}</h2>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-3" aria-live="polite">
        <span className="text-[28px] font-semibold leading-tight tracking-tight tabular-nums text-navy-950 md:text-[32px]">{inr(value)}</span>
        <span className="text-sm text-slate-600">from {count === 1 ? "1 order" : `${count} orders`}</span>
      </p>

      <div className="mt-4 grid h-28 grid-cols-7 items-end gap-2 sm:gap-3" onMouseLeave={() => setActive(null)}>
        {days.map((d, i) => (
          <button
            key={i} type="button" onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} onClick={() => setActive(active === i ? null : i)}
            aria-label={`${dayName(d, "long")}: ${d.count} orders, ${inr(d.value)}`} className="group flex h-full cursor-pointer items-end justify-center rounded-md"
          >
            {d.count > 0 ? (
              <span
                className={cx("vd-bar block w-full max-w-9 rounded-t-[4px] transition-colors duration-200", i === 6 ? "bg-brand-600" : active === i ? "bg-slate-500" : "bg-slate-300 group-hover:bg-slate-400")}
                style={{ height: `${Math.max(8, Math.round((d.count / max) * 100))}%`, "--i": i }}
              />
            ) : (
              <span className="block h-0.5 w-full max-w-9 rounded-full bg-slate-200" />
            )}
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-7 gap-2 border-t border-slate-100 pt-2 sm:gap-3" aria-hidden="true">
        {days.map((d, i) => (
          <span key={i} className={cx("text-center text-xs", i === 6 ? "font-semibold text-brand-700" : active === i ? "font-semibold text-navy-950" : "text-slate-600")}>
            {i === 6 ? "Today" : dayName(d, "short")}
          </span>
        ))}
      </div>
    </div>
  );
}
