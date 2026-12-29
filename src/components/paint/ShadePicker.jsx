import { useId, useState } from "react";
import { ChevronRightIcon } from "../ui/Icons";
import ShadeSheet from "./ShadeSheet";
import { extraText, tierName } from "./shadeText";

/** The colour the paint is mixed in: the chosen one, and the sheet to choose another. value: null for white, as it comes. */
export default function ShadePicker({ product, rates, value, onChange }) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const pick = (shade) => {
    onChange(shade);
    setIsOpen(false);
  };
  return (
    <div data-testid="shade-picker">
      <p id={id} className="mb-2 text-[15px] font-semibold text-navy-950">Colour</p>
      <button
        type="button" aria-haspopup="dialog" aria-labelledby={`${id} ${id}-value`} onClick={() => setIsOpen(true)}
        className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl bg-cement-100 px-3 py-2 text-left transition-colors hover:bg-cement-200"
      >
        <span className={`h-10 w-10 shrink-0 rounded-lg ring-1 ring-inset ring-navy-950/10 ${value && !value.hex ? "bg-cement-200" : "bg-white"}`} style={value?.hex ? { backgroundColor: value.hex } : undefined} />
        <span id={`${id}-value`} className="min-w-0 flex-1 leading-tight">
          <span className="block break-words text-[15px] font-semibold text-navy-950">{!value ? "White" : [value.name, value.code].filter(Boolean).join(", ")}</span>
          <span className="mt-0.5 block text-[13px] text-slate-600 tabular-nums">{!value ? "As it comes, or choose a colour" : `${tierName(value.tier)} colour, ${extraText(rates, value.tier).replace("No", "no")}`}</span>
        </span>
        <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-500" />
      </button>
      <ShadeSheet open={isOpen} onClose={() => setIsOpen(false)} product={product} rates={rates} value={value} onPick={pick} />
    </div>
  );
}
