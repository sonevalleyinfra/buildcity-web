import { Field } from "../../pages/vendor/ui/primitives";
import { LOOSE_SIZES, NO_SIZE } from "../../utils/steelPricing";
import Choices from "../ui/Choices";
import SizeList from "./SizeList";

/**
 * Admin's setup of a loose material sold by the CFT: one rate (sand, stone dust) or a rate per size (gitti), and the
 * lowest minimum order a shop may set (docs/rules.md 7.1)
 */
export default function LooseSizeEditor({ value, onChange }) {
  const { sizes } = value;
  const isOneRate = sizes.length === 1 && Number(sizes[0].mm) === NO_SIZE;
  const setSize = (mm, patch) => onChange({ ...value, sizes: sizes.map((s) => (s.mm === mm ? { ...s, ...patch } : s)) });
  // Switching keeps the first rate typed, so nothing is lost by trying the other way
  const setBySize = (bySize) => {
    if (bySize === !isOneRate) return;
    const rate = sizes[0]?.rate ?? "";
    onChange({ ...value, sizes: bySize ? [10, 20, 40].map((mm) => ({ mm, rate })) : [{ mm: NO_SIZE, rate }] });
  };

  return (
    <div className="space-y-5" data-testid="loose-size-editor">
      <div>
        <Choices
          legend="Rates" value={!isOneRate} onChange={setBySize}
          options={[{ value: false, label: "One rate", note: "Sand, stone dust" }, { value: true, label: "A rate per size", note: "Gitti" }]}
        />
        <p className="mt-2 text-[13px] leading-snug text-slate-600">Suggested rates only. Each shop sets its own rate, minimum order and delivery charge.</p>
      </div>
      {isOneRate ? (
        <Field label="Suggested rate" prefix="₹" suffix="per CFT" aria-label="Suggested rate per CFT" type="number" inputMode="decimal" min="0" step="any" placeholder="48" value={sizes[0].rate} onChange={(e) => setSize(sizes[0].mm, { rate: e.target.value })} />
      ) : (
        <SizeList
          sizes={sizes} unused={LOOSE_SIZES.filter((mm) => !sizes.some((s) => Number(s.mm) === mm))} range={[2, 150]} otherLabel="Other size in mm" keepsOne
          columns={[{ key: "rate", label: "Rate ₹ per CFT", name: (mm) => `${mm} mm suggested rate`, placeholder: "60" }]}
          onChange={setSize}
          onAdd={(mm) => onChange({ ...value, sizes: [...sizes, { mm, rate: "" }].sort((a, b) => a.mm - b.mm) })}
          onRemove={(mm) => onChange({ ...value, sizes: sizes.filter((s) => s.mm !== mm) })}
        />
      )}
      <Field
        label="Lowest minimum order a shop may set" suffix="CFT" aria-label="Lowest minimum order in CFT" type="number" inputMode="numeric" min="1" step="1"
        value={value.minQty ?? ""} onChange={(e) => onChange({ ...value, minQty: e.target.value === "" ? "" : Number(e.target.value) })} hint="A tractor trolley is about 100 CFT, a dumper about 400 CFT."
      />
    </div>
  );
}
