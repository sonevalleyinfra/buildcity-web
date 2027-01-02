import NumberInput from "../tmt/NumberInput";
import { setAllGradeDiscounts, setGradeActive, setGradeMrp, setGradePrice, sharedGradeDiscount } from "./gradeDraft";

const DISCOUNTS = [0, 5, 10, 15, 20];

function GradeRow({ row, onMrp, onPrice, onActive }) {
  const mrp = Number(row.mrp);
  const price = Number(row.price);
  const tooHigh = row.active && mrp > 0 && price > mrp;
  const note = tooHigh
    ? "Your price is higher than the MRP"
    : !row.active
    ? "Not sold. Enter an MRP to sell this grade."
    : mrp > price && price > 0
    ? `${Math.round(((mrp - price) / mrp) * 100)}% off`
    : "";

  return (
    <div className="py-2.5" data-testid={`grade-row-${row.grade}`}>
      <div className="grid grid-cols-[100px_1fr_1fr] items-center gap-2">
        <label className="flex min-h-[44px] cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={row.active}
            aria-label={`Sell grade ${row.grade}`}
            onChange={(e) => onActive(e.target.checked)}
            className="h-5 w-5 shrink-0 accent-brand-600"
          />
          <span className={`text-sm font-semibold ${row.active ? "text-slate-900" : "text-slate-500"}`}>{row.grade}</span>
        </label>
        <NumberInput label={`${row.grade} MRP`} prefix="₹" value={row.mrp} onChange={(e) => onMrp(e.target.value)} />
        <NumberInput label={`${row.grade} your price`} prefix="₹" value={row.price} onChange={(e) => onPrice(e.target.value)} />
      </div>
      <p className={`mt-1 min-h-4 pl-[108px] text-xs tabular-nums ${tooHigh ? "font-medium text-rose-600" : "text-slate-500"}`}>{note}</p>
    </div>
  );
}

export default function GradeRateForm({ value, onChange }) {
  const discount = sharedGradeDiscount(value);
  return (
    <div className="space-y-5" data-testid="grade-rate-form">
      <section>
        <h4 className="text-sm font-semibold text-slate-900">Your discount on MRP</h4>
        <p className="text-xs text-slate-500">Fills your price for every grade. You can still change any price below.</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {DISCOUNTS.map((pct) => {
            const on = discount !== "" && Number(discount) === pct;
            return (
              <button
                key={pct}
                type="button"
                aria-pressed={on}
                onClick={() => onChange(setAllGradeDiscounts(value, pct))}
                className={`h-11 min-w-12 cursor-pointer rounded-xl px-3 text-sm font-medium tabular-nums transition-colors ${
                  on ? "bg-brand-50 text-brand-800 ring-2 ring-brand-600" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
                }`}
              >
                {pct}%
              </button>
            );
          })}
          <NumberInput
            label="Discount percent"
            suffix="%"
            className="w-24"
            max="90"
            placeholder="Other"
            value={discount}
            onChange={(e) => onChange(setAllGradeDiscounts(value, e.target.value))}
          />
        </div>
      </section>

      <section>
        <h4 className="text-sm font-semibold text-slate-900">Price of each option ({value.unit || "Per Piece"})</h4>
        <div className="mt-2 grid grid-cols-[100px_1fr_1fr] gap-2 text-xs font-medium text-slate-500">
          <span>Option</span>
          <span>MRP</span>
          <span>Your price</span>
        </div>
        <div className="divide-y divide-slate-100">
          {value.rows.map((row) => (
            <GradeRow
              key={row.grade}
              row={row}
              onMrp={(v) => onChange(setGradeMrp(value, row.grade, v))}
              onPrice={(v) => onChange(setGradePrice(value, row.grade, v))}
              onActive={(on) => onChange(setGradeActive(value, row.grade, on))}
            />
          ))}
        </div>
      </section>

      <section>
        <h4 className="text-sm font-semibold text-slate-900">Stock available</h4>
        <div className="mt-2 max-w-48">
          <NumberInput
            label="Stock in units"
            value={value.stockQty}
            onChange={(e) => onChange({ ...value, stockQty: e.target.value })}
          />
        </div>
      </section>
    </div>
  );
}
