import Button from "../Button";
import AreaField from "../ui/AreaField";
import Choices from "../ui/Choices";
import MaterialsInPrice from "./MaterialsInPrice";
import { GRADES, materialsOf, serviceRates } from "../../data/servicesData";
import { rupees } from "../../utils/priceDisplay";
import { areaProblem, hasGrades, lakhText, serviceEstimate } from "../../utils/serviceBooking";

/** What the work would cost: choose how it is done, see the price at once. choice: { service, withMaterial, grade, area, works, brands } */
export default function EstimateStep({ choice, onChange, ownBrands, onOwnBrands, onNext }) {
  const { service, withMaterial, grade, area, works } = choice;
  const { rate, total } = serviceEstimate(choice);
  const problem = areaProblem(service, area);
  const graded = hasGrades(service, withMaterial);
  const wholeBuilding = service.id === "construction" || service.id === "architect";
  const materials = withMaterial ? materialsOf(service, grade) : [];
  const perSqFt = (amount) => `₹${rupees(amount)} / sq ft`;

  return (
    <div className="grid gap-9 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-x-16">
      <div className="space-y-7">
        <Choices
          multiple compact layout="wrap" legend="What do you need?" hint="Choose all that fit" value={works} onChange={(next) => onChange({ works: next })}
          options={service.subServices.map((work) => ({ value: work, label: work }))}
        />
        <Choices
          legend={service.id === "architect" ? "How much of it?" : "With or without material?"} value={withMaterial ? "with_material" : "without_material"}
          onChange={(mode) => onChange({ withMaterial: mode === "with_material" })}
          options={serviceRates(service).map((r) => ({ value: r.mode, label: r.label, note: r.mode === "with_material" && service.id !== "architect" ? `from ${perSqFt(r.rate)}` : perSqFt(r.rate) }))}
        />
        {graded && (
          <Choices
            legend="Grade of the material" value={grade} onChange={(next) => onChange({ grade: next })}
            options={GRADES.map((g) => ({ value: g.id, label: g.name, note: perSqFt(serviceEstimate({ ...choice, grade: g.id }).rate) }))}
          />
        )}
        <AreaField
          label={wholeBuilding ? "Built-up area, all floors together" : "Size of the work"} value={area} problem={problem}
          hint={`From ${rupees(service.minArea)} sq ft`} onChange={(next) => onChange({ area: next })}
        />
      </div>

      <section aria-label="Estimate" className="rounded-2xl bg-navy-950 p-5 text-white sm:p-7 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
        <p className="text-[15px] text-slate-300">About</p>
        <p className="rate mt-1 text-[46px] leading-none lg:text-[54px]" aria-live="polite">{problem ? "₹" : lakhText(total)}</p>
        <p className="mt-3 text-[15px] text-slate-300 tabular-nums">{problem ? "Enter the size to see it" : `${rupees(area)} sq ft at ${perSqFt(rate)}`}</p>
        <Button type="button" className="mt-6" disabled={Boolean(problem)} onClick={onNext}>Book a free site visit</Button>
        <p className="mt-4 text-sm leading-relaxed text-slate-300">An engineer measures the site and gives you a written estimate. You decide after that, and there is no advance to pay.</p>
      </section>

      {materials.length > 0 && <MaterialsInPrice choice={choice} materials={materials} own={ownBrands} onOwn={onOwnBrands} onBrands={(brands) => onChange({ brands })} />}
    </div>
  );
}
