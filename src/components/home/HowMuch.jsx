import { Link } from "react-router-dom";
import { HINDI } from "../../data/hindiWords";
import { WORKS, WorkIcon } from "../../data/works";

/** The way into the material calculator: pick the job, and it opens with that job chosen. */
export default function HowMuch() {
  return (
    <section aria-labelledby="how-much-title" className="lg:flex lg:items-center lg:justify-between lg:gap-10">
      <div>
        <h2 id="how-much-title" className="display text-[24px] text-navy-950 lg:text-[30px]">How much do you need?</h2>
        <p className="mt-1.5 max-w-[34ch] text-pretty text-sm leading-snug text-slate-600 sm:max-w-none lg:max-w-[42ch] lg:text-[15px]">
          <span lang="hi" className="hindi mr-1.5 text-[17px] text-navy-950">{HINDI.howMuch}</span>
          Give the size and see the bags, kilos and cost at today's rates.
        </p>
      </div>
      <ul className="mt-3.5 grid grid-cols-3 gap-2 sm:grid-cols-6 lg:mt-0 lg:w-[38rem] lg:shrink-0 lg:gap-2.5">
        {WORKS.map((w) => (
          <li key={w.key}>
            <Link
              to={`/calculator?work=${w.key}`}
              className="flex h-full flex-col items-center rounded-2xl bg-cement-50 px-1 pb-3 pt-3.5 text-center text-navy-950 transition-colors hover:bg-cement-100 active:bg-cement-200"
            >
              <WorkIcon work={w.key} className="h-8 w-8 lg:h-9 lg:w-9" />
              <span className="mt-2 text-xs font-semibold leading-tight lg:text-[13px]">{w.name}</span>
              <span lang="hi" className="hindi mt-1 text-[13px] leading-tight text-slate-600 lg:text-[15px]">{w.hindi}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
