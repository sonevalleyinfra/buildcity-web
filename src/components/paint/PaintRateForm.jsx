import NumberInput from "../tmt/NumberInput";
import { rupees } from "../../utils/priceDisplay";
import { tinLabel } from "../../utils/paintPricing";
import { setAllDiscounts, setTinActive, setTinMrp, setTinPrice, sharedDiscount } from "./paintDraft";

const tins = (n) => `${rupees(n)} ${n === 1 ? "tin" : "tins"}`;
const DISCOUNTS = [0, 5, 10, 15, 20];

function TinRow({ tin, onMrp, onPrice, onActive }) {
  const label = tinLabel(tin.ml);
  const mrp = Number(tin.mrp);
  const price = Number(tin.price);
  const tooHigh = tin.active && mrp > 0 && price > mrp;
  const perLitre = price > 0 ? Math.round((price / tin.ml) * 1000) : 0;
  const note = tooHigh
    ? "Your price is higher than the MRP"
    : !tin.active
    ? "Not sold. Enter an MRP to sell this tin."
    : [mrp > price && price > 0 && `${Math.round(((mrp - price) / mrp) * 100)}% off`, tin.ml !== 1000 && perLitre > 0 && `₹${rupees(perLitre)} a litre`].filter(Boolean).join(" · ");
  return (
    <div className="py-2.5" data-testid={`tin-row-${tin.ml}`}>
      <div className="grid grid-cols-[84px_1fr_1fr] items-center gap-2">
        <label className="flex min-h-[44px] cursor-pointer items-center gap-2">
          <input type="checkbox" checked={tin.active} aria-label={`Sell the ${label} tin`} onChange={(e) => onActive(e.target.checked)} className="h-5 w-5 shrink-0 accent-brand-600" />
          <span className={`text-sm font-semibold tabular-nums ${tin.active ? "text-slate-900" : "text-slate-500"}`}>{label}</span>
        </label>
        <NumberInput label={`${label} MRP`} prefix="₹" value={tin.mrp} onChange={(e) => onMrp(e.target.value)} />
        <NumberInput label={`${label} your price`} prefix="₹" value={tin.price} onChange={(e) => onPrice(e.target.value)} />
      </div>
      <p className={`mt-1 min-h-4 pl-[92px] text-xs tabular-nums ${tooHigh ? "font-medium text-rose-600" : "text-slate-500"}`}>{note}</p>
    </div>
  );
}

/** One shop's price for each tin of a paint, and its stock in litres (docs/rules.md section 8) */
export default function PaintRateForm({ value, onChange }) {
  const discount = sharedDiscount(value);
  const stock = Number(value.stockQty);
  const biggest = Math.max(...value.sizes.filter((s) => s.active).map((s) => s.ml), 0);
  return (
    <div className="space-y-5" data-testid="paint-rate-form">
      <section>
        <h4 className="text-sm font-semibold text-slate-900">Your discount on MRP</h4>
        <p className="text-xs text-slate-500">Fills your price for every tin. You can still change any price below.</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {DISCOUNTS.map((pct) => {
            const on = discount !== "" && Number(discount) === pct;
            return (
              <button
                key={pct} type="button" aria-pressed={on} onClick={() => onChange(setAllDiscounts(value, pct))}
                className={`h-11 min-w-12 cursor-pointer rounded-xl px-3 text-sm font-medium tabular-nums transition-colors ${on ? "bg-brand-50 text-brand-800 ring-2 ring-brand-600" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"}`}
              >
                {pct}%
              </button>
            );
          })}
          <NumberInput label="Discount percent" suffix="%" className="w-24" max="90" placeholder="Other" value={discount} onChange={(e) => onChange(setAllDiscounts(value, e.target.value))} />
        </div>
      </section>

      <section>
        <h4 className="text-sm font-semibold text-slate-900">Price of each tin</h4>
        <div className="mt-2 grid grid-cols-[84px_1fr_1fr] gap-2 text-xs font-medium text-slate-500">
          <span>Tin</span>
          <span>MRP</span>
          <span>Your price</span>
        </div>
        <div className="divide-y divide-slate-100">
          {value.sizes.map((tin) => (
            <TinRow
              key={tin.ml} tin={tin}
              onMrp={(v) => onChange(setTinMrp(value, tin.ml, v))}
              onPrice={(v) => onChange(setTinPrice(value, tin.ml, v))}
              onActive={(on) => onChange(setTinActive(value, tin.ml, on))}
            />
          ))}
        </div>
      </section>

      <section>
        <label className="block">
          <span className="text-sm font-semibold text-slate-900">Total stock in litres, all tins together</span>
          <NumberInput label="Total stock in litres" suffix="L" className="mt-1.5" inputMode="numeric" step="1" placeholder="e.g. 200" value={value.stockQty} onChange={(e) => onChange({ ...value, stockQty: e.target.value })} />
        </label>
        <p className="mt-1 text-xs tabular-nums text-slate-500">
          {biggest > 0 && stock > 0 ? `Enough for ${tins(Math.floor((stock * 1000) / biggest))} of ${tinLabel(biggest)}. ` : ""}Goes down by itself when customers order.
        </p>
      </section>
    </div>
  );
}
