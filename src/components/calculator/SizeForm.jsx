import { useId, useState } from "react";
import { joinFeet, splitFeet } from "../../utils/feet";
import { WORK_FIELDS, fieldProblem } from "../../utils/materialEstimate";
import AreaField from "../ui/AreaField";
import { BOX, INPUT, cleanNumber } from "../ui/numberBox";

const OPTION_NAMES = { inside: "Inside", outside: "Outside", ceiling: "Ceiling" };
// The same size has another name for some choices: a ceiling has a width, a house is not a room
function labelOf(work, field, values) {
  if (work === "plaster" && values.place === "ceiling" && field.key === "height") return "Width";
  if (work === "paint" && values.place === "outside") return { length: "House length", width: "House width" }[field.key] || field.label;
  return field.label;
}

function optionText(field, option) {
  if (field.key === "coats") return option === 1 ? "1 coat" : `${option} coats`;
  if (field.type === "inches") return `${option} in`;
  return OPTION_NAMES[option] || String(option);
}

function FeetField({ label, value, problem, onChange }) {
  const id = useId();
  const [text, setText] = useState(() => {
    if (value === "") return { feet: "", inches: "" };
    const { feet, inches } = splitFeet(value);
    return { feet: String(feet), inches: inches ? String(inches) : "" };
  });
  const type = (part, raw) => {
    const next = { ...text, [part]: cleanNumber(raw) };
    if (part === "inches" && Number(next.inches) >= 12) return; // that is another foot
    setText(next);
    onChange(joinFeet(next.feet, next.inches));
  };
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-medium text-slate-700">{label}</legend>
      <div className="grid grid-cols-[1.15fr_1fr] gap-1.5">
        <label className={`${BOX} pl-3 pr-2.5 ${problem ? "ring-rose-500" : ""}`}>
          <input
            type="text" inputMode="decimal" autoComplete="off" value={text.feet} onChange={(e) => type("feet", e.target.value)} onFocus={(e) => e.target.select()}
            aria-label={`${label}, feet`} aria-invalid={Boolean(problem)} aria-describedby={problem ? id : undefined} className={INPUT}
          />
          <span aria-hidden="true" className="pl-1 text-sm text-slate-500">ft</span>
        </label>
        <label className={`${BOX} pl-3 pr-2.5`}>
          <input
            type="text" inputMode="decimal" autoComplete="off" value={text.inches} placeholder="0" onChange={(e) => type("inches", e.target.value)} onFocus={(e) => e.target.select()}
            aria-label={`${label}, inches`} className={INPUT}
          />
          <span aria-hidden="true" className="pl-1 text-sm text-slate-500">in</span>
        </label>
      </div>
      {problem && <p id={id} className="mt-1 text-xs text-rose-700">{problem}</p>}
    </fieldset>
  );
}

function OptionField({ label, field, value, onChange }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-slate-700">{label}</legend>
      <div className="flex gap-1.5">
        {field.options.map((option) => {
          const on = option === value;
          return (
            <label
              key={option}
              className={`relative flex h-12 min-w-0 flex-1 select-none items-center justify-center rounded-xl px-2 text-[15px] font-semibold tabular-nums transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-600 ${
                on ? "bg-navy-950 text-white" : "bg-white text-navy-950 ring-1 ring-slate-300 hover:bg-cement-50"
              }`}
            >
              <input type="radio" name={field.key} checked={on} onChange={() => onChange(option)} className="absolute inset-0 m-0 h-full w-full cursor-pointer opacity-0" />
              {optionText(field, option)}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** The sizes of one job. Give it key={work}: what is typed belongs to that job. */
export default function SizeForm({ work, values, onChange }) {
  const fields = WORK_FIELDS[work].filter((f) => !(f.key === "openings" && values.place === "ceiling"));
  return (
    <form onSubmit={(e) => e.preventDefault()} className="grid grid-cols-2 gap-x-3 gap-y-4" aria-label="Sizes">
      {fields.map((field) => {
        const label = labelOf(work, field, values);
        const value = values[field.key] ?? "";
        const change = (next) => onChange(field.key, next);
        if (field.options) return <div key={field.key} className="col-span-2"><OptionField label={label} field={field} value={value} onChange={change} /></div>;
        const problem = fieldProblem(field, value);
        if (field.type === "feet") return <FeetField key={field.key} label={label} value={value} problem={problem} onChange={change} />;
        return (
          <div key={field.key} className="col-span-2">
            <AreaField label={label} value={value} problem={problem} onChange={change} hint={field.key === "openings" ? "A door is about 21 sq ft, a window about 15." : ""} />
          </div>
        );
      })}
    </form>
  );
}
