import { CloseIcon, PlusIcon } from "../ui/Icons";
import { LOOSE_LOADS, NO_SIZE, sizeText } from "../../utils/steelPricing";
import { rupees } from "../../utils/priceDisplay";
import NumberInput from "./NumberInput";

const [TROLLEY] = LOOSE_LOADS;
// "₹4,500 a trolley (100 CFT)": what the rate means for the load customers ask about
const perTrolley = (rate) => (Number(rate) > 0 ? `₹${rupees(Math.round(Number(rate) * TROLLEY.qty))} a ${TROLLEY.name.toLowerCase()} (${TROLLEY.qty} CFT)` : "");

function SizeRow({ size, onChange }) {
  const name = sizeText("CFT", size.mm);
  return (
    <div className="py-2.5" data-testid={`loose-row-${size.mm}`}>
      <div className="grid grid-cols-[96px_1fr] items-center gap-2">
        <label className="flex min-h-[44px] cursor-pointer items-center gap-2">
          <input
            type="checkbox" checked={size.active} aria-label={`Sell ${name}`}
            onChange={(e) => onChange({ active: e.target.checked })} className="h-5 w-5 shrink-0 accent-brand-600"
          />
          <span className={`text-sm font-semibold tabular-nums ${size.active ? "text-slate-900" : "text-slate-400"}`}>{name}</span>
        </label>
        <NumberInput label={`${name} your rate`} prefix="₹" suffix="/ CFT" value={size.rate} disabled={!size.active} onChange={(e) => onChange({ rate: e.target.value })} />
      </div>
      <p className="mt-1 pl-[104px] text-xs tabular-nums text-slate-500">{size.active ? perTrolley(size.rate) : "Not sold"}</p>
    </div>
  );
}

/**
 * One vendor's terms for sand or gitti: rate per CFT (per size where the material has sizes), minimum order,
 * bulk discount and delivery. No MRP and no stock count (docs/rules.md section 7).
 */
export default function LooseRateForm({ value, onChange }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const setSize = (mm, patch) => set({ sizes: value.sizes.map((s) => (s.mm === mm ? { ...s, ...patch } : s)) });
  const setSlab = (index, patch) => set({ slabs: value.slabs.map((s, i) => (i === index ? { ...s, ...patch } : s)) });
  const setDelivery = (patch) => set({ delivery: { ...value.delivery, ...patch } });
  const addSlab = () => {
    const last = value.slabs[value.slabs.length - 1];
    set({ slabs: [...value.slabs, { minKg: last ? (Number(last.minKg) || 400) * 2 : 400, pct: "" }] });
  };
  const oneRate = value.sizes.length === 1 && value.sizes[0].mm === NO_SIZE;
  const limit = Number(value.delivery.limitKg) > 0 ? `${rupees(value.delivery.limitKg)} CFT` : "the limit";

  return (
    <div className="space-y-5" data-testid="loose-rate-form">
      {oneRate ? (
        <section>
          <label className="block">
            <span className="text-sm font-semibold text-slate-900">Your rate</span>
            <NumberInput
              label="Your rate per CFT" prefix="₹" suffix="/ CFT" className="mt-1.5" placeholder={`e.g. ${value.sizes[0].suggested || 45}`}
              value={value.sizes[0].rate} onChange={(e) => setSize(NO_SIZE, { rate: e.target.value, active: true })}
            />
          </label>
          <p className="mt-1 text-xs tabular-nums text-slate-500">{perTrolley(value.sizes[0].rate) || "Sold loose, per CFT."}</p>
        </section>
      ) : (
        <section>
          <h4 className="text-sm font-semibold text-slate-900">Your rate for each size</h4>
          <p className="text-xs text-slate-500">Sold loose, per CFT. Untick the sizes you don't supply.</p>
          <div className="divide-y divide-slate-100">
            {value.sizes.map((s) => (
              <SizeRow key={s.mm} size={s} onChange={(patch) => setSize(s.mm, patch)} />
            ))}
          </div>
        </section>
      )}

      <section>
        <label className="block">
          <span className="text-sm font-semibold text-slate-900">Smallest order you deliver</span>
          <NumberInput
            label="Minimum order in CFT" suffix="CFT" className="mt-1.5" inputMode="numeric" step="1"
            value={value.minQty} onChange={(e) => set({ minQty: e.target.value })}
          />
        </label>
        <p className="mt-1 text-xs tabular-nums text-slate-500">
          {!oneRate && "All sizes in one order count together. "}A {TROLLEY.name.toLowerCase()} is about {TROLLEY.qty} CFT. Not below {rupees(value.lowestMinQty)} CFT.
        </p>
      </section>

      <section>
        <h4 className="text-sm font-semibold text-slate-900">Bulk discount</h4>
        <p className="text-xs text-slate-500">Optional. A lower rate for bigger orders{oneRate ? "" : ", all sizes together"}.</p>
        <div className="mt-2 space-y-2">
          {value.slabs.map((s, i) => (
            <div key={i} className="grid grid-cols-[auto_1fr_auto_1fr_36px] items-center gap-2 text-sm text-slate-600">
              <span>From</span>
              <NumberInput label={`Step ${i + 1} quantity in CFT`} suffix="CFT" value={s.minKg} onChange={(e) => setSlab(i, { minKg: e.target.value })} />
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
        <h4 className="text-sm font-semibold text-slate-900">Delivery charge</h4>
        <p className="text-xs text-slate-500">Based on all the sand and gitti in the customer's order from your shop. 0 = free.</p>
        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <span className="mb-1 block text-xs font-medium text-slate-600">Quantity limit</span>
            <NumberInput label="Delivery limit in CFT" suffix="CFT" value={value.delivery.limitKg} onChange={(e) => setDelivery({ limitKg: e.target.value })} />
          </div>
          <div>
            <span className="mb-1 block text-xs font-medium tabular-nums text-slate-600">Under {limit}</span>
            <NumberInput label="Delivery charge below the limit" prefix="₹" placeholder="e.g. 500" value={value.delivery.below} onChange={(e) => setDelivery({ below: e.target.value })} />
          </div>
          <div>
            <span className="mb-1 block text-xs font-medium tabular-nums text-slate-600">{limit} and above</span>
            <NumberInput label="Delivery charge at or above the limit" prefix="₹" value={value.delivery.above} onChange={(e) => setDelivery({ above: e.target.value })} />
          </div>
        </div>
      </section>

      <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
        Stock is not counted for sand and gitti. Pause the listing on days you can't supply. Material can't be returned once it is unloaded.
      </p>
    </div>
  );
}
