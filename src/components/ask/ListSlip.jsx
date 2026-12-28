import { useMemo } from "react";
import cement from "../../assets/slip/cement.svg";
import gitti from "../../assets/slip/gitti.svg";
import sand from "../../assets/slip/sand.svg";
import tmt from "../../assets/slip/tmt.svg";
import { useStorefront } from "../../context/AdminContext";
import { useRegion } from "../../context/RegionContext";
import { needOffers } from "../../utils/estimateOffers";
import { findMart } from "../../utils/martMinimum";
import { rupees } from "../../utils/priceDisplay";

// The hand-written words are outlines (scripts/fonts/handwriting.py); the amounts here are what they say
const LINES = [
  { key: "cement", words: cement, need: { material: "cement", unit: "bag", qty: 50 } },
  { key: "tmt", words: tmt, need: { material: "tmt", unit: "kg", qty: 500 } },
  { key: "sand", words: sand, need: { material: "sand", unit: "CFT", qty: 100 } },
  { key: "gitti", words: gitti, need: { material: "gitti", unit: "CFT", qty: 100 } },
];
const whole = (n) => `₹${rupees(Math.round(n))}`;

/** A mason's list on a page from an exercise book, with what each line really costs here today printed next to it */
export default function ListSlip({ className = "" }) {
  const { products, marts } = useStorefront();
  const { region } = useRegion();
  const costs = useMemo(() => LINES.map(({ need }) => needOffers(need, products, region, findMart(marts, "tmt"))[0]?.cost || 0), [products, region, marts]);
  const sum = costs.reduce((a, b) => a + b, 0);
  return (
    <div role="img" aria-label="A list written by hand: cement, steel, sand and gitti, with today's price next to each line" className={`@container flex items-stretch ${className}`}>
      <div className="slip-paper relative min-w-0 flex-1 bg-white pb-6 pt-3">
        <span className="absolute inset-y-0 left-7 w-px bg-[#e5a08f] lg:left-9" />
        {LINES.map((line) => (
          <span key={line.key} className="flex h-11 items-end border-b border-[#c5d5ee] pl-9 lg:h-[3.75rem] lg:pl-12">
            {/* As large as the longest line (5.1 times as wide as high) allows; the writing stands on the line, tails below it */}
            <img src={line.words} alt="" decoding="async" className="h-[min(2.6rem,calc((100cqw-9rem)/5.1))] w-auto max-w-none translate-y-[30%] lg:h-[min(3.5rem,calc((100cqw-12.5rem)/5.1))]" />
          </span>
        ))}
      </div>
      <div className="flex w-[6.25rem] shrink-0 flex-col bg-navy-950 pt-3 text-white lg:w-36">
        {costs.map((cost, i) => (
          <span key={LINES[i].key} className="rate flex h-11 items-end justify-end border-b border-white/15 pb-2 pr-3.5 text-[22px] lg:h-[3.75rem] lg:pb-3 lg:pr-5 lg:text-[30px]">
            {cost > 0 && <span className="bc-fade-in">{whole(cost)}</span>}
          </span>
        ))}
        <span className="rate flex flex-1 items-center justify-end bg-brand-600 py-2.5 pr-3.5 text-[24px] lg:py-3.5 lg:pr-5 lg:text-[34px]">{sum > 0 && <span className="bc-fade-in">{whole(sum)}</span>}</span>
      </div>
    </div>
  );
}
