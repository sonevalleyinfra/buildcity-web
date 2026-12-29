import { useId, useState } from "react";
import { Link } from "react-router-dom";
import ProductPhoto from "../ui/ProductPhoto";
import { boardRate } from "../../utils/rates";

const SHOWN_FIRST = 5;
const WORTH_HIDING = 3; // a button in place of one or two rows saves nothing

/** One material's products with the rate of each, the lowest first. material: utils/rates.js */
export default function RateList({ material: m }) {
  const id = useId();
  const [all, setAll] = useState(false);
  const { offers } = m;
  const isLong = offers.length >= SHOWN_FIRST + WORTH_HIDING;
  return (
    <section aria-labelledby={id}>
      <div className="flex items-baseline justify-between gap-4 border-b-2 border-navy-950 pb-2">
        <h2 id={id} className="display text-[24px] text-navy-950 lg:text-[28px]">
          {m.name} <span lang="hi" className="hindi ml-1 text-[19px] text-brand-600 lg:text-[21px]">{m.hindi}</span>
        </h2>
        <p className="shrink-0 text-[13px] text-slate-600">per {m.unitName}</p>
      </div>
      <ul className="divide-y divide-cement-200">
        {(isLong && !all ? offers.slice(0, SHOWN_FIRST) : offers).map(({ product, rate, min }) => (
          <li key={product.id}>
            <Link to={`/product/${product.id}`} className="group flex items-center gap-3.5 rounded-lg py-3">
              <span className="block h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-cement-100">
                <ProductPhoto product={product} widths={[96, 160]} sizes="48px" className="h-full w-full object-contain mix-blend-multiply" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[15px] font-medium leading-snug text-navy-950 decoration-slate-400 underline-offset-4 group-hover:underline">{product.name}</span>
                {min && <span className="mt-0.5 block text-[13px] leading-tight text-slate-600 tabular-nums">Minimum {min}</span>}
              </span>
              <span className="rate shrink-0 text-[24px] text-navy-950">{boardRate(rate)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {isLong && (
        <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="h-11 w-full cursor-pointer rounded-xl bg-cement-100 text-sm font-semibold text-navy-950 transition-colors hover:bg-cement-200 active:scale-[0.99] tabular-nums">
          {all ? "Show fewer" : `Show ${offers.length - SHOWN_FIRST} more`}<span className="sr-only"> {m.name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())} rates</span>
        </button>
      )}
    </section>
  );
}
