import { useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import Footer from "../../components/Footer";
import Navbar from "../../components/Navbar";
import MobileHeader from "../../components/ui/MobileHeader";
import NeedList from "../../components/calculator/NeedList";
import SizeForm from "../../components/calculator/SizeForm";
import WorkDrawing from "../../components/calculator/WorkDrawing";
import { jobInWords, jobPath } from "../../components/calculator/jobWords";
import { ChevronRightIcon } from "../../components/ui/Icons";
import { shareUrl } from "../../config/site";
import { HINDI } from "../../data/hindiWords";
import { WORKS, WorkIcon } from "../../data/works";
import { WORK_FIELDS, estimateMaterials, startValues } from "../../utils/materialEstimate";
import { rupees } from "../../utils/priceDisplay";
import { areaProblem, findService, lakhText, serviceEstimate } from "../../utils/serviceBooking";
import usePageTitle from "../../utils/usePageTitle";

const HOW = {
  house: [
    "For each square foot of a usual brick and RCC house: 0.4 bag of cement, 4 kg of steel, 1.3 CFT of sand, 1.35 CFT of gitti and 8 bricks.",
    "Paint is two coats inside and outside.",
    "Tiles, doors, wiring, pipes, boundary walls, water tanks and deep foundations are extra.",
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

// What the same house costs when BuildCity builds it, with the size filled in on the page it leads to
function CompleteHouse({ area }) {
  const service = findService("construction");
  if (areaProblem(service, area)) return null;
  const { rate, total } = serviceEstimate({ service, withMaterial: true, grade: "basic", area });
  return (
    <div className="mt-3 border-t border-white/15 pt-1.5">
      <Link to={`/services/${service.id}?${new URLSearchParams({ mode: "with_material", tier: "basic", area })}`} className="group -mx-2 -mb-1.5 flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-white/10">
        <span className="min-w-0">
          <span className="block text-base font-semibold leading-tight">Complete house</span>
          <span className="mt-1 block text-[13px] leading-snug text-slate-300 tabular-nums">With bricks, tiles, fittings and labour, from ₹{rupees(rate)} per sq ft</span>
        </span>
        <span className="flex shrink-0 items-center gap-1">
          <span className="rate text-[26px]">{lakhText(total)}</span>
          <ChevronRightIcon className="-mr-1 h-5 w-5 text-brand-300 transition-transform duration-200 group-hover:translate-x-0.5" />
        </span>
      </Link>
    </div>
  );
}

/** "Home price calculator": what a house, or one job in it, costs in material today, and how much of each it takes */
export default function Calculator() {
  const [params, setParams] = useSearchParams();
  const work = WORK_FIELDS[params.get("work")] ? params.get("work") : WORKS[0].key;
  const values = valuesFrom(params, work);
  const result = estimateMaterials(work, values);
  const tiles = useRef(null);
  usePageTitle("Home price calculator: cement, steel, sand and paint for your house");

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

  return (
    <div data-storefront className="min-h-screen bg-white">
      <div className="hidden lg:block"><Navbar /></div>
      <MobileHeader title="Home price calculator" subtitle={<span lang="hi" className="hindi text-[13px] text-brand-700">{HINDI.homePrice}</span>} />

      <main className={`mx-auto max-w-6xl px-4 pt-4 sm:px-6 lg:pt-10 ${Capacitor.isNativePlatform() ? "pb-28" : "pb-14"}`}>
        <div className="hidden flex-wrap items-baseline gap-x-4 gap-y-1 lg:flex">
          <h1 className="display text-[44px] text-navy-950">Home price calculator</h1>
          <p lang="hi" className="hindi text-[30px] leading-tight text-brand-600">{HINDI.homePrice}</p>
        </div>

        <nav aria-label="Kind of work" className="-mx-4 sm:mx-0 lg:mt-6">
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

        <div className="mt-4 grid gap-4 sm:gap-6 lg:mt-6 lg:grid-cols-[26rem_minmax(0,1fr)] lg:gap-14">
          <section aria-label="Sizes" className="-mx-4 bg-cement-50 px-4 pb-5 pt-2 sm:mx-0 sm:rounded-3xl sm:px-6 sm:pb-6 sm:pt-3 lg:sticky lg:top-24 lg:self-start">
            <WorkDrawing key={work} work={work} values={values} className="mx-auto block h-auto w-full max-w-[19rem] sm:max-w-md" />
            <div className="mt-2"><SizeForm key={work} work={work} values={values} onChange={setValue} /></div>
          </section>

          <section aria-label="Price and material">
            {result ? (
              <NeedList key={work} needs={result.needs} title={jobInWords(work, values)} link={shareUrl(jobPath(work, values))} size={`${result.size.value.toLocaleString("en-IN")} ${result.size.unit}`}>
                {work === "house" && <CompleteHouse area={result.size.value} />}
              </NeedList>
            ) : (
              <p className="rounded-2xl bg-cement-50 px-5 py-8 text-center text-[15px] text-slate-600">Enter the missing size to see the price.</p>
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
