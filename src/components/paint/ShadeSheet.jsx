import { useId, useState } from "react";
import { CheckIcon } from "../ui/Icons";
import SearchField from "../ui/SearchField";
import SlideSheet from "../ui/SlideSheet";
import { PAINT_SHADES, SHADE_FAMILIES, suitsPaint } from "../../data/paintShades";
import { SHADE_TIERS } from "../../utils/colorantRates";
import OwnShade from "./OwnShade";
import { findShades } from "./shadeSearch";
import { extraText, HEADINGS } from "./shadeText";

const Tick = ({ className }) => (
  <span className={`flex h-6 w-6 items-center justify-center rounded-full bg-navy-950 text-white ${className}`}><CheckIcon className="h-3.5 w-3.5" strokeWidth={2.6} /></span>
);

function Swatch({ shade, isChosen, onPick }) {
  return (
    <button type="button" aria-pressed={isChosen} onClick={() => onPick(shade)} className="group block w-full cursor-pointer text-left">
      <span
        style={{ backgroundColor: shade.hex }}
        className={`relative block h-16 rounded-xl ring-inset transition-transform group-active:scale-95 ${isChosen ? "ring-2 ring-navy-950" : "ring-1 ring-navy-950/10"}`}
      >
        {isChosen && <Tick className="absolute right-1.5 top-1.5" />}
      </span>
      <span className="mt-1.5 block break-words text-[13px] font-medium leading-tight text-navy-950 group-hover:text-brand-700">{shade.name}</span>
      <span className="mt-0.5 block text-xs text-slate-600 tabular-nums">{shade.code}</span>
    </button>
  );
}

function Shades({ product, rates, value, onPick }) {
  const [text, setText] = useState("");
  const [family, setFamily] = useState("");
  const offered = PAINT_SHADES.filter((shade) => suitsPaint(shade, product));
  const found = findShades(offered, { text, family });
  const isWhole = !text.trim() && !family;
  // Nothing in the whole list: then it can only be a code from a shade card
  const isUnknown = Boolean(text.trim()) && found.length === 0 && findShades(offered, { text }).length === 0;

  return (
    <div className="mt-4 min-h-[70dvh] space-y-6 sm:min-h-[36rem]">
      <div className="space-y-3">
        <SearchField label="Search colours" value={text} onChange={setText} onSubmit={(e) => e.preventDefault()} placeholder="Blue, mustard or a code" />
        <div role="group" aria-label="Kinds of colours" className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 sm:-mx-7 sm:px-7">
          {["", ...SHADE_FAMILIES].map((name) => (
            <button
              key={name} type="button" aria-pressed={family === name} onClick={() => setFamily(name)}
              className="h-10 shrink-0 cursor-pointer select-none whitespace-nowrap rounded-full bg-cement-100 px-4 text-sm font-semibold text-navy-950 transition-colors hover:bg-cement-200 active:scale-[0.98] aria-pressed:bg-navy-950 aria-pressed:text-white"
            >
              {name || "All"}
            </button>
          ))}
        </div>
      </div>
      <p role="status" className="sr-only">{isWhole ? "" : `${found.length} colours found`}</p>

      {isWhole && (
        <button type="button" aria-pressed={!value} onClick={() => onPick(null)} className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl bg-cement-100 px-3 py-2 text-left transition-colors hover:bg-cement-200">
          <span className="h-10 w-10 shrink-0 rounded-lg bg-white ring-1 ring-inset ring-navy-950/10" />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block text-[15px] font-semibold text-navy-950">White</span>
            <span className="mt-0.5 block text-[13px] text-slate-600">As it comes, no extra</span>
          </span>
          {!value && <Tick className="shrink-0" />}
        </button>
      )}

      {SHADE_TIERS.map((tier) => {
        const shades = found.filter((shade) => shade.tier === tier);
        return shades.length > 0 && (
          <section key={tier}>
            <div className="mb-2.5 flex items-baseline justify-between gap-3">
              <h3 className="text-[15px] font-semibold text-navy-950">{HEADINGS[tier]}</h3>
              <p className="text-[13px] text-slate-600 tabular-nums">{extraText(rates, tier)}</p>
            </div>
            <ul className="grid grid-cols-3 gap-x-2.5 gap-y-4">
              {shades.map((shade) => <li key={shade.code}><Swatch shade={shade} isChosen={value?.code === shade.code} onPick={onPick} /></li>)}
            </ul>
          </section>
        );
      })}
      {found.length === 0 && !isUnknown && <p className="text-[15px] leading-snug text-slate-600">Not among the {family.toLowerCase()}. Choose All to see it.</p>}

      {(isWhole || isUnknown) && (
        <section className={isWhole ? "border-t border-cement-200 pt-6" : ""}>
          <h3 className="text-[15px] font-semibold text-navy-950">{isUnknown ? `“${text.trim()}” is not in our list` : "Another colour from a shade card?"}</h3>
          <p className="mb-4 mt-1 text-[13px] leading-snug text-slate-600">{isUnknown ? "Is it from a shade card? Then order it by its code." : "Order it by its code."}</p>
          <OwnShade key={isUnknown ? text : ""} start={isUnknown ? text.trim() : ""} product={product} rates={rates} onPick={onPick} />
        </section>
      )}
      {(isWhole || found.length > 0) && (
        <p className="text-pretty text-[13px] leading-snug text-slate-600">
          A screen shows colours a little differently from the wall.
          {offered.length < PAINT_SHADES.length && ` ${PAINT_SHADES.length - offered.length} colours for inside walls are left out, as this paint is for outside.`}
        </p>
      )}
    </div>
  );
}

/** All colours a paint can be had in, what each costs more, and a field for the code of any other. onPick(shade): null for white. */
export default function ShadeSheet({ open, onClose, ...shades }) {
  const heading = useId();
  return (
    <SlideSheet open={open} onClose={onClose} labelledBy={heading}>
      <h2 id={heading} className="display pr-12 text-[26px] text-navy-950">Choose a colour</h2>
      <Shades {...shades} />
    </SlideSheet>
  );
}
