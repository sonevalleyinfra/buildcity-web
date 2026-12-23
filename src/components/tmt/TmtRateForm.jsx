import { CloseIcon, PlusIcon } from "../ui/Icons";
import { round2, unitWord } from "../../utils/steelPricing";
import { rupees } from "../../utils/priceDisplay";

const inputCls =
  "h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 text-base sm:text-sm font-medium tabular-nums text-slate-900 outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10 disabled:bg-slate-50 disabled:text-slate-400";

function NumberInput({ label, prefix, suffix, className = "", ...props }) {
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

function SizeRow({ size, perKg, onChange }) {
  const rate = Number(size.rate);
  const mrp = Number(size.mrp);
  const tooHigh = size.active && rate > 0 && mrp > 0 && rate > mrp;
  const off = rate > 0 && mrp > rate ? Math.round(((mrp - rate) / mrp) * 100) : 0;
  const other = rate > 0
    ? (perKg ? `₹${rupees(Math.round(rate * size.kgPerBar))} a bar` : `₹${rupees(round2(rate / size.kgPerBar))} a kg`)
    : "";
  return (
    <div className="py-2.5" data-testid={`tmt-row-${size.mm}`}>
      <div className="grid grid-cols-[84px_1fr_1fr] items-center gap-2">
        <label className="flex min-h-[44px] cursor-pointer items-center gap-2">
          <input
            type="checkbox" checked={size.active} aria-label={`Sell ${size.mm} mm`}
            onChange={(e) => onChange({ active: e.target.checked })} className="h-5 w-5 shrink-0 accent-brand-600"
          />
          <span className={`text-sm font-semibold tabular-nums ${size.active ? "text-slate-900" : "text-slate-400"}`}>{size.mm} mm</span>
        </label>
        <NumberInput label={`${size.mm} mm MRP`} prefix="₹" value={size.mrp} disabled={!size.active} onChange={(e) => onChange({ mrp: e.target.value })} />
        <NumberInput label={`${size.mm} mm your rate`} prefix="₹" value={size.rate} disabled={!size.active} onChange={(e) => onChange({ rate: e.target.value })} />
      </div>
      <p className={`mt-1 pl-[92px] text-xs tabular-nums ${tooHigh ? "font-medium text-rose-600" : "text-slate-500"}`}>
        {!size.active
          ? "Not sold"
          : tooHigh
          ? "Your rate is higher than the MRP"
          : [`1 bar = ${size.kgPerBar} kg`, other && `${other}`, off > 0 && `${off}% off MRP`].filter(Boolean).join(" · ")}
      </p>
    </div>
  );
}

/**
 * One vendor's rates for a TMT brand: rate per thickness, total stock, bulk discount and delivery.
 * Used by the vendor's add and edit sheets and by the DR's add-listing form (docs/rules.md section 6).
 */
export default function TmtRateForm({ value, onChange }) {
  const perKg = value.sellBy !== "PIECE";
  const unit = unitWord(value.sellBy);
  const set = (patch) => onChange({ ...value, ...patch });
  const setSize = (mm, patch) => set({ sizes: value.sizes.map((s) => (s.mm === mm ? { ...s, ...patch } : s)) });
  const setSlab = (index, patch) => set({ slabs: value.slabs.map((s, i) => (i === index ? { ...s, ...patch } : s)) });
  const setDelivery = (patch) => set({ delivery: { ...value.delivery, ...patch } });
  const addSlab = () => {
    const last = value.slabs[value.slabs.length - 1];
    set({ slabs: [...value.slabs, { minKg: last ? (Number(last.minKg) || 1000) * 2 : 1000, pct: "" }] });
  };
  const limit = Number(value.delivery.limitKg) > 0 ? `${rupees(value.delivery.limitKg)} kg` : "the limit";

  return (
    <div className="space-y-5" data-testid="tmt-rate-form">
      <section>
        <h4 className="text-sm font-semibold text-slate-900">Your rate for each thickness</h4>
        <p className="text-xs text-slate-500">Sold per {unit}. Untick the sizes you don't stock.</p>
        <div className="mt-2 grid grid-cols-[84px_1fr_1fr] gap-2 text-xs font-medium text-slate-500">
          <span>Size</span>
          <span>MRP / {unit}</span>
          <span>Your rate / {unit}</span>
        </div>
        <div className="divide-y divide-slate-100">
          {value.sizes.map((s) => (
            <SizeRow key={s.mm} size={s} perKg={perKg} onChange={(patch) => setSize(s.mm, patch)} />
          ))}
        </div>
      </section>

      <section>
        <label className="block">
          <span className="text-sm font-semibold text-slate-900">Total stock, all sizes together</span>
          <NumberInput
            label={perKg ? "Total stock in kg" : "Total stock in bars"} suffix={perKg ? "kg" : "bars"} className="mt-1.5" inputMode="numeric" step="1"
            placeholder={perKg ? "e.g. 5000" : "e.g. 400"} value={value.stockQty} onChange={(e) => set({ stockQty: e.target.value })}
          />
        </label>
        {perKg && Number(value.stockQty) > 0 && (
          <p className="mt-1 text-xs tabular-nums text-slate-500">= {rupees(round2(Number(value.stockQty) / 1000))} tonnes</p>
        )}
      </section>

      <section>
        <h4 className="text-sm font-semibold text-slate-900">Bulk discount</h4>
        <p className="text-xs text-slate-500">Optional. All thicknesses of this product in one order count together.</p>
        <div className="mt-2 space-y-2">
          {value.slabs.map((s, i) => (
            <div key={i} className="grid grid-cols-[auto_1fr_auto_1fr_36px] items-center gap-2 text-sm text-slate-600">
              <span>From</span>
              <NumberInput label={`Step ${i + 1} weight in kg`} suffix="kg" value={s.minKg} onChange={(e) => setSlab(i, { minKg: e.target.value })} />
              <span>get</span>
              <NumberInput label={`Step ${i + 1} discount percent`} suffix="%" placeholder="2" value={s.pct} onChange={(e) => setSlab(i, { pct: e.target.value })} />
              <button
                type="button" aria-label={`Remove step ${i + 1}`} onClick={() => set({ slabs: value.slabs.filter((_, x) => x !== i) })}
                className="flex h-11 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
          ))}
          {value.slabs.length < 10 && (
            <button
              type="button" onClick={addSlab}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <PlusIcon className="h-4 w-4" /> Add discount step
            </button>
          )}
        </div>
      </section>

      <section>
        <h4 className="text-sm font-semibold text-slate-900">Delivery charge for TMT</h4>
        <p className="text-xs text-slate-500">Based on all the TMT in the customer's order from this shop. 0 = free.</p>
        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <span className="mb-1 block text-xs font-medium text-slate-600">Weight limit</span>
            <NumberInput label="Delivery weight limit in kg" suffix="kg" value={value.delivery.limitKg} onChange={(e) => setDelivery({ limitKg: e.target.value })} />
          </div>
          <div>
            <span className="mb-1 block text-xs font-medium tabular-nums text-slate-600">Under {limit}</span>
            <NumberInput label="Delivery charge below the limit" prefix="₹" placeholder="e.g. 600" value={value.delivery.below} onChange={(e) => setDelivery({ below: e.target.value })} />
          </div>
          <div>
            <span className="mb-1 block text-xs font-medium tabular-nums text-slate-600">{limit} and above</span>
            <NumberInput label="Delivery charge at or above the limit" prefix="₹" value={value.delivery.above} onChange={(e) => setDelivery({ above: e.target.value })} />
          </div>
        </div>
      </section>
    </div>
  );
}
