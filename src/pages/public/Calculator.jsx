import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import Footer from "../../components/Footer";
import Navbar from "../../components/Navbar";
import MobileHeader from "../../components/ui/MobileHeader";
import NeedList from "../../components/calculator/NeedList";
import SizeForm from "../../components/calculator/SizeForm";
import WorkDrawing from "../../components/calculator/WorkDrawing";
import { shareUrl } from "../../config/site";
import { HINDI } from "../../data/hindiWords";
import { WORKS, WorkIcon } from "../../data/works";
import { feetText } from "../../utils/feet";
import { WORK_FIELDS, estimateMaterials, startValues } from "../../utils/materialEstimate";
import usePageTitle from "../../utils/usePageTitle";

const HOW = {
  house: [
    "For each square foot of a usual brick and RCC house: 0.4 bag of cement, 4 kg of steel, 1.3 CFT of sand, 1.35 CFT of gitti and 8 bricks.",
    "Paint is two coats inside and outside.",
    "Boundary walls, water tanks, tiles and deep foundations are extra.",
  ],
  slab: ["M20 concrete: 1 part cement, 1.5 sand, 3 gitti. About 8 bags for each cubic metre.", "80 kg of steel for each cubic metre of slab. Beams and columns are extra."],
  wall: ["Bricks of 9 x 4.5 x 3 inches, about 1,050 for 100 sq ft of a 9 inch wall.", "Mortar of 1 part cement to 6 sand, and 1 to 4 for a 4.5 inch wall."],
  plaster: ["Inside: 12 mm thick, 1 part cement to 6 sand.", "Outside: 20 mm thick, 1 to 4. Ceiling: 6 mm thick, 1 to 3.", "This is for one side of the wall."],
  floor: ["The concrete under tiles or stone: 1 part cement, 2 sand, 4 gitti.", "The sand and cement bed that tiles are laid in is extra."],
  paint: ["Inside: the four walls and the ceiling of a room. Outside: the walls round the house.", "One litre covers about 70 sq ft inside and 55 sq ft outside with two coats.", "Putty and primer are extra."],
};

/** The sizes in the address, else the usual ones: a link to the page opens it with the same sizes */
function valuesFrom(params, work) {
  const values = startValues(work);
  WORK_FIELDS[work].forEach((field) => {
    const raw = params.get(field.key);
    if (raw === null) return;
    if (field.options) values[field.key] = field.options.find((o) => String(o) === raw) ?? field.start;
    else values[field.key] = raw === "" || !Number.isFinite(Number(raw)) ? "" : Number(raw);
  });
  return values;
}

/** "Roof slab, 20 ft x 15 ft, 5 in" */
function jobInWords(work, values) {
  const { name } = WORKS.find((w) => w.key === work);
  const place = values.place === "ceiling" ? "ceiling" : values.place;
  if (work === "house") return `${name}, ${Number(values.area).toLocaleString("en-IN")} sq ft, ${values.floors === 1 ? "1 floor" : `${values.floors} floors`}`;
  const sides = ["length", "width", "height"].filter((k) => values[k]).map((k) => feetText(values[k])).join(" x ");
  return [name, place, sides, values.thickness && `${values.thickness} in`].filter(Boolean).join(", ");
}

export default function Calculator() {
  const [params, setParams] = useSearchParams();
  const work = WORK_FIELDS[params.get("work")] ? params.get("work") : WORKS[0].key;
  const values = valuesFrom(params, work);
  const result = estimateMaterials(work, values);
  const tiles = useRef(null);
  usePageTitle("How much cement, steel, sand and paint you need");

  // The chosen job is in view, also when the page opens with one further along the row
  useEffect(() => {
    const row = tiles.current;
    const on = row?.querySelector('[aria-current="true"]');
    if (on && row.scrollWidth > row.clientWidth) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.clientWidth) / 2, behavior: "smooth" });
  }, [work]);

  const setValue = (key, value) =>
    setParams((now) => {
      const next = new URLSearchParams({ work });
      WORK_FIELDS[work].forEach((f) => now.get("work") === work && now.has(f.key) && next.set(f.key, now.get(f.key)));
      next.set(key, String(value));
      return next;
    }, { replace: true });

  const query = new URLSearchParams({ work, ...Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v)])) });

  return (
    <div data-storefront className="min-h-screen bg-white">
      <div className="hidden lg:block"><Navbar /></div>
      <MobileHeader title="Material calculator" titleAs="p" />

      <main className={`mx-auto max-w-6xl px-4 pt-4 sm:px-6 lg:pt-10 ${Capacitor.isNativePlatform() ? "pb-28" : "pb-14"}`}>
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="display text-[28px] text-navy-950 lg:text-[44px]">How much do you need?</h1>
          <p lang="hi" className="hindi text-[21px] leading-tight text-brand-600 lg:text-[30px]">{HINDI.howMuch}</p>
        </div>

        <nav aria-label="Kind of work" className="-mx-4 mt-4 sm:mx-0 lg:mt-6">
          <ul ref={tiles} className="no-scrollbar relative flex gap-2 overflow-x-auto px-4 sm:px-0">
            {WORKS.map((w) => {
              const on = w.key === work;
              return (
                <li key={w.key} className="shrink-0 lg:flex-1">
                  <button
                    type="button" onClick={() => setParams({ work: w.key }, { replace: true })} aria-current={on || undefined}
                    className={`flex h-14 w-full cursor-pointer select-none items-center gap-2.5 rounded-2xl pl-3 pr-4 text-left transition-colors ${on ? "bg-navy-950 text-white" : "bg-cement-100 text-navy-950 hover:bg-cement-200"}`}
                  >
                    <WorkIcon work={w.key} className={`h-7 w-7 shrink-0 ${on ? "[&_.text-brand-600]:text-brand-400" : ""}`} />
                    <span className="whitespace-nowrap">
                      <span className="block text-sm font-semibold leading-tight">{w.name}</span>
                      <span lang="hi" className={`hindi block text-[14px] leading-tight ${on ? "text-brand-300" : "text-slate-600"}`}>{w.hindi}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="mt-4 grid gap-8 lg:mt-6 lg:grid-cols-[26rem_minmax(0,1fr)] lg:gap-14">
          <section aria-label="Sizes" className="-mx-4 bg-cement-50 px-4 pb-6 pt-3 sm:mx-0 sm:rounded-3xl sm:px-6 lg:sticky lg:top-24 lg:self-start">
            <WorkDrawing key={work} work={work} values={values} className="mx-auto block h-auto w-full max-w-md" />
            <div className="mt-2"><SizeForm key={work} work={work} values={values} onChange={setValue} /></div>
          </section>

          <section aria-labelledby="needs-title">
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 id="needs-title" className="display text-[24px] text-navy-950 lg:text-[30px]">What you need</h2>
              {result && <p className="text-sm text-slate-600 tabular-nums" aria-live="polite">for {result.size.value.toLocaleString("en-IN")} {result.size.unit}</p>}
            </div>
            {result ? (
              <NeedList key={work} needs={result.needs} title={jobInWords(work, values)} link={shareUrl(`/calculator?${query}`)} />
            ) : (
              <p className="rounded-2xl bg-cement-50 px-5 py-8 text-center text-[15px] text-slate-600">Enter the missing size to see the list.</p>
            )}
            <details className="group mt-6 rounded-2xl bg-cement-50 px-4 py-3.5 text-sm text-slate-700">
              <summary className="cursor-pointer select-none font-semibold text-navy-950">How this is worked out</summary>
              <ul className="mt-2.5 list-disc space-y-1.5 pl-5 leading-relaxed">{HOW[work].map((line) => <li key={line}>{line}</li>)}</ul>
            </details>
            <p className="mt-3 text-[13px] leading-relaxed text-slate-600">These are estimates. The drawing and your engineer or mason decide the final quantities.</p>
          </section>
        </div>
      </main>

      {!Capacitor.isNativePlatform() && <Footer />}
    </div>
  );
}
