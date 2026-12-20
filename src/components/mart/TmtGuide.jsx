import { useId, useState } from "react";
import { rupees } from "../../utils/priceDisplay";
import { round2, standardBarKg } from "../../utils/steelPricing";

// Common sizes in houses, as published by Indian steel makers. The 12 mm floor for columns is IS 456:2000, clause 26.5.3.1.
const USES = [
  ["Rings in beams and columns", "8 mm"],
  ["Roof slab", "8 and 10 mm"],
  ["Footing", "10 and 12 mm"],
  ["Beams", "12 and 16 mm"],
  ["Columns", "12, 16 and 20 mm, never below 12 mm"],
];

// IS 1786:2008 with its amendments, Table 3: least yield stress in N/mm² and least elongation in percent
const GRADES = [
  ["Fe 500", 500, 12],
  ["Fe 500D", 500, 16],
  ["Fe 550", 550, 10],
  ["Fe 550D", 550, 14.5],
];

const Heading = ({ children }) => <h3 className="text-[15px] font-semibold text-navy-950">{children}</h3>;

function BarConverter({ sizes }) {
  const id = useId();
  const [mm, setMm] = useState(sizes.includes(12) ? 12 : sizes[0]);
  const [typed, setTyped] = useState({ unit: "kg", text: "500" });
  const size = sizes.includes(mm) ? mm : sizes[0];
  const barKg = standardBarKg(size);
  const amount = Number(typed.text) || 0;
  const kg = typed.unit === "kg" ? typed.text : amount ? String(round2(amount * barKg)) : "";
  const bars = typed.unit === "bars" ? typed.text : amount ? String(Math.round(amount / barKg)) : "";
  const field = "mt-1 h-11 w-full rounded-xl bg-white px-3 text-base font-semibold text-navy-950 tabular-nums ring-1 ring-slate-300 outline-none focus:ring-2 focus:ring-brand-500";
  const input = (unit, label, value) => (
    <label className="block min-w-0 text-[13px] text-slate-600">
      {label}
      <input
        type="text" inputMode="numeric" value={value} className={field}
        onChange={(e) => setTyped({ unit, text: e.target.value.replace(/\D/g, "").slice(0, 6) })}
      />
    </label>
  );
  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        <label htmlFor={id} className="block min-w-0 text-[13px] text-slate-600">
          Thickness
          <select id={id} value={size} onChange={(e) => setMm(Number(e.target.value))} className={`${field} cursor-pointer`}>
            {sizes.map((s) => <option key={s} value={s}>{s} mm</option>)}
          </select>
        </label>
        {input("kg", "Weight in kg", kg)}
        {input("bars", "Bars, about", bars)}
      </div>
      <p className="mt-2 text-[13px] leading-snug text-slate-600 tabular-nums">
        By the IS 1786 standard, one 12 m bar of {size} mm weighs {rupees(barKg)} kg. A brand's own bars can differ a little.
      </p>
    </div>
  );
}

/** Short buying guide below the board. Every figure comes from the standard or from what brands publish. */
export default function TmtGuide({ sizes }) {
  return (
    <section className="space-y-6 border-t border-slate-200 pt-6" aria-labelledby="tmt-guide" data-testid="tmt-guide">
      <h2 id="tmt-guide" className="text-lg font-semibold tracking-tight text-navy-950">Before you buy TMT</h2>
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
        <div className="space-y-3">
          <Heading>Which thickness goes where</Heading>
          <dl className="divide-y divide-slate-200 text-sm leading-snug tabular-nums">
            {USES.map(([part, size]) => (
              <div key={part} className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-600">{part}</dt>
                <dd className="max-w-[55%] text-right font-semibold text-navy-950">{size}</dd>
              </div>
            ))}
          </dl>
          <p className="text-[13px] leading-snug text-slate-600">These are common sizes in houses. Ask your engineer for the thickness and quantity your building needs.</p>
        </div>

        <div className="space-y-3">
          <Heading>What the grade means</Heading>
          <table className="w-full text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 align-bottom text-[13px] leading-snug text-slate-600">
                <th scope="col" className="py-2 pr-2 font-medium">Grade</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Strength, N/mm²</th>
                <th scope="col" className="py-2 pl-2 text-right font-medium">Stretch before breaking</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {GRADES.map(([grade, strength, stretch]) => (
                <tr key={grade}>
                  <th scope="row" className="py-2.5 pr-2 font-semibold text-navy-950">{grade}</th>
                  <td className="px-2 py-2.5 text-right text-navy-950">{strength}</td>
                  <td className="py-2.5 pl-2 text-right text-navy-950">{stretch}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[13px] leading-snug text-slate-600">The number is the strength. D steel is just as strong and stretches more before it breaks. These are the least values IS 1786 allows.</p>
        </div>

        <div className="space-y-3">
          <Heading>Turn kg into bars</Heading>
          <BarConverter sizes={sizes} />
        </div>

        <div className="space-y-3">
          <Heading>When the steel arrives</Heading>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-snug text-slate-700 marker:text-slate-400">
            <li>Each bundle should have a tag with the grade, thickness and cast number.</li>
            <li>The maker's or brand's name should be rolled into every bar. Check that it's the brand you ordered.</li>
            <li>Weigh the steel before you accept it, or count the bars and multiply by the weight of one.</li>
            <li>Under IS 1786 a lot may weigh up to 7% more or less than standard for bars up to 10 mm, 5% for 12 and 16 mm, and 3% for thicker bars.</li>
          </ul>
        </div>
      </div>
    </section>
  );
}
