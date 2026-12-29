import { Field } from "../../pages/vendor/ui/primitives";
import { STANDARD_SIZES, DEFAULT_BAR_LENGTH_M, isLoose, round2, standardBarKg } from "../../utils/steelPricing";
import Choices from "../ui/Choices";
import LooseSizeEditor from "./LooseSizeEditor";
import SizeList from "./SizeList";
import { newSize } from "./tmtDraft";

/** Admin's setup of a product priced by size: TMT by thickness, or sand and gitti by the CFT */
export default function TmtSizeEditor(props) {
  return isLoose(props.value) ? <LooseSizeEditor value={props.value} onChange={props.onChange} /> : <SteelSizeEditor {...props} />;
}

// The thicknesses of one TMT brand: how it is sold, what each bar weighs and the suggested rate
function SteelSizeEditor({ value, onChange, sellByLocked = false }) {
  const { sellBy, sizes } = value;
  const lengthM = Number(value.barLengthM) || DEFAULT_BAR_LENGTH_M;
  const perKg = sellBy !== "PIECE";
  const setLength = (raw) => {
    const next = Number(raw);
    // Weights the admin typed by hand stay; standard ones follow the new length
    const nextSizes = next > 0
      ? sizes.map((s) => (Number(s.kgPerBar) === standardBarKg(s.mm, lengthM) ? { ...s, kgPerBar: standardBarKg(s.mm, next) } : s))
      : sizes;
    onChange({ ...value, barLengthM: raw, sizes: nextSizes });
  };
  const otherRate = ({ rate, kgPerBar }) => {
    if (!(Number(rate) > 0 && Number(kgPerBar) > 0)) return "";
    return perKg ? `₹${Math.round(rate * kgPerBar).toLocaleString("en-IN")} a bar` : `₹${round2(rate / kgPerBar)} a kg`;
  };

  return (
    <div className="space-y-5" data-testid="tmt-size-editor">
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <div>
          <Choices
            legend="Sold by" compact value={sellBy} onChange={(next) => onChange({ ...value, sellBy: next })}
            options={[{ value: "KG", label: "The kg" }, { value: "PIECE", label: "The bar" }].map((o) => ({ ...o, disabled: sellByLocked && sellBy !== o.value }))}
          />
          {sellByLocked && <p className="mt-2 text-[13px] text-slate-600">Shops already sell this product, so this can&apos;t change.</p>}
        </div>
        <Field label="Length of a bar" suffix="metres" type="number" inputMode="decimal" min="1" max="30" step="any" value={value.barLengthM} onChange={(e) => setLength(e.target.value)} />
      </div>
      <div>
        <p className="text-[15px] font-semibold text-navy-950">Thicknesses this brand makes</p>
        <p className="mb-3 mt-0.5 text-[13px] leading-snug text-slate-600">Suggested rates only: each shop sets its own. The weights start from the IS 1786 standard. Change them if the brand&apos;s chart says otherwise.</p>
        <SizeList
          sizes={sizes} unused={STANDARD_SIZES.filter((mm) => !sizes.some((s) => Number(s.mm) === mm))} range={[1, 60]} otherLabel="Other thickness in mm"
          columns={[
            { key: "kgPerBar", label: "1 bar weighs (kg)", name: (mm) => `${mm} mm bar weight in kg` },
            { key: "rate", label: perKg ? "Rate ₹ per kg" : "Rate ₹ per bar", name: (mm) => `${mm} mm suggested rate`, placeholder: perKg ? "64" : "680", note: otherRate },
          ]}
          onChange={(mm, patch) => onChange({ ...value, sizes: sizes.map((s) => (s.mm === mm ? { ...s, ...patch } : s)) })}
          onAdd={(mm) => onChange({ ...value, sizes: [...sizes, newSize(mm, lengthM)].sort((a, b) => a.mm - b.mm) })}
          onRemove={(mm) => onChange({ ...value, sizes: sizes.filter((s) => s.mm !== mm) })}
        />
      </div>
    </div>
  );
}
