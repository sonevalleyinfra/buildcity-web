import { useEffect, useRef } from "react";
import { ChevronDownIcon, CloseIcon, PlusIcon } from "../ui/Icons";
import { rupees } from "../../utils/priceDisplay";
import { findSize, formatQty, round2 } from "../../utils/steelPricing";
import { maxTmtQty } from "../../utils/tmtCart";
import { gradeName, sizesOf } from "../../utils/martListings";

export const MAX_COMPARED = 3;

const inStock = (product) => maxTmtQty(product.tmt, product.stockQty) >= 1;
const perKg = ({ tmt }, size) => (tmt.sellBy === "PIECE" ? round2(size.rate / size.kgPerBar) : size.rate);

function deliveryText({ limitKg, below, above }) {
  const charge = (amount) => (Number(amount) > 0 ? `₹${rupees(amount)}` : "Free");
  if (Number(below) === Number(above)) return charge(above);
  return `${charge(below)} below ${rupees(limitKg)} kg, then ${charge(above).toLowerCase()}`;
}

function Row({ label, products, children }) {
  return (
    <tr className="align-top">
      <th scope="row" className="sticky left-0 z-10 border-b border-slate-100 bg-white py-3 pl-4 pr-2 text-[13px] font-medium leading-snug text-slate-600 lg:w-40 lg:pl-6">{label}</th>
      {products.map((p) => (
        <td key={p.id} className="border-b border-slate-100 px-1.5 py-3 text-sm leading-snug text-navy-950 tabular-nums last:pr-4 lg:px-2">{children(p)}</td>
      ))}
    </tr>
  );
}

function Group({ title, span }) {
  return (
    <tr>
      <th scope="colgroup" colSpan={span} className="px-4 pb-1 pt-6 text-left text-base font-semibold tracking-tight text-navy-950 lg:px-6">{title}</th>
    </tr>
  );
}

/** Two or three brands side by side: only what the shop and the brand have entered. A full-height sheet on phones, a side panel on desktop. */
export default function CompareSheet({ products, options, showShop, onChange, onClose }) {
  const ref = useRef(null);
  // The browser's own dialog keeps focus inside and the page behind it out of reach
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const ids = products.map((p) => p.id);
  const unused = options.filter((p) => !ids.includes(p.id));
  const nameOf = (p) => (showShop && p.vendorName ? `${p.name}, ${p.vendorName}` : p.name);
  const sizes = sizesOf(products);
  const missing = <span className="text-slate-500">Not sold</span>;

  return (
    <dialog
      ref={ref} aria-labelledby="mart-compare-title" data-testid="mart-compare"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className="bc-sheet-up fixed inset-x-0 bottom-0 top-auto m-0 h-[calc(100dvh-2.5rem)] max-h-none w-full max-w-none overflow-hidden rounded-t-3xl bg-white p-0 backdrop:bg-slate-950/50 lg:left-auto lg:right-0 lg:top-0 lg:h-dvh lg:w-[760px] lg:rounded-none"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 px-4 py-3 lg:px-6 lg:pt-5">
          <h2 id="mart-compare-title" className="text-lg font-semibold tracking-tight text-navy-950">Compare brands</h2>
          <button
            type="button" onClick={onClose} aria-label="Close comparison"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 cursor-pointer"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto overscroll-contain pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <table className="w-full table-fixed border-separate border-spacing-0 text-left">
            <colgroup>
              <col className="w-[76px] lg:w-40" />
              {products.map((p) => <col key={p.id} />)}
            </colgroup>
            <thead>
              <tr className="align-top">
                <td className="sticky left-0 top-0 z-30 border-b border-slate-200 bg-white" />
                {products.map((p, i) => (
                  <th key={p.id} scope="col" className="sticky top-0 z-20 border-b border-slate-200 bg-white px-1 pb-2 pt-1 font-normal last:pr-4 lg:px-2">
                    {/* The full name wraps in the box; the select itself lies on top of it, unseen */}
                    <span className="relative flex min-h-11 items-center rounded-xl bg-white px-1.5 pb-5 pt-1.5 ring-1 ring-inset ring-slate-300 transition-colors focus-within:ring-2 focus-within:ring-brand-500 hover:bg-slate-50 lg:py-1.5 lg:pl-3 lg:pr-8">
                      <span className={`line-clamp-4 min-w-0 flex-1 break-words font-semibold leading-snug text-navy-950 lg:text-sm ${products.length > 2 ? "text-xs" : "text-[13px]"}`}>{nameOf(p)}</span>
                      <ChevronDownIcon className="absolute bottom-1.5 right-2 h-3.5 w-3.5 text-slate-500 lg:bottom-1/2 lg:right-3 lg:translate-y-1/2" strokeWidth={2.2} />
                      <select
                        aria-label={`Brand ${i + 1}`} value={p.id}
                        onChange={(e) => onChange(ids.map((id, n) => (n === i ? e.target.value : id)))}
                        className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0"
                      >
                        {options.map((o) => <option key={o.id} value={o.id} disabled={o.id !== p.id && ids.includes(o.id)}>{nameOf(o)}</option>)}
                      </select>
                    </span>
                    {products.length > 2 && (
                      <button
                        type="button" onClick={() => onChange(ids.filter((id) => id !== p.id))} aria-label={`Remove ${p.name} from comparison`}
                        className="ml-0.5 inline-flex min-h-9 items-center px-1 text-[13px] font-medium text-slate-600 underline underline-offset-2 hover:text-navy-950 cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <Row label="Grade" products={products}>{(p) => gradeName(p.grade) || "Not given"}</Row>
              <Row label="In stock" products={products}>
                {(p) => (inStock(p) ? formatQty(p.tmt.sellBy, maxTmtQty(p.tmt, p.stockQty)) : <span className="font-medium text-amber-700">Out of stock</span>)}
              </Row>
              <Group title="Rate per kg" span={products.length + 1} />
              {sizes.map((mm) => {
                // As on the board, a sold-out brand is never the lowest
                const rates = products.filter((p) => inStock(p) && findSize(p.tmt, mm)).map((p) => perKg(p, findSize(p.tmt, mm)));
                const lowest = new Set(rates).size > 1 ? Math.min(...rates) : null;
                return (
                  <Row key={mm} label={<>{mm} mm<span className="sr-only"> rate</span></>} products={products}>
                    {(p) => {
                      const size = findSize(p.tmt, mm);
                      if (!size) return missing;
                      const rate = perKg(p, size);
                      const perBar = p.tmt.sellBy === "PIECE";
                      return (
                        <>
                          <span className="block text-base font-semibold">₹{rupees(rate)}</span>
                          {rate === lowest && inStock(p) && <span className="block text-[13px] font-semibold text-emerald-700">Lowest rate</span>}
                          {perBar && <span className="block text-[13px] text-slate-500">₹{rupees(size.rate)} a bar</span>}
                          {size.mrp > size.rate && <span className="block text-[13px] text-slate-500">MRP ₹{rupees(size.mrp)}{perBar ? " a bar" : ""}</span>}
                        </>
                      );
                    }}
                  </Row>
                );
              })}

              <Group title="Bulk discount and delivery" span={products.length + 1} />
              <Row label="Discount" products={products}>
                {(p) => (p.tmt.slabs.length === 0 ? "None" : p.tmt.slabs.map((s) => <span key={s.minKg} className="block">{s.pct}% from {rupees(s.minKg)} kg</span>))}
              </Row>
              <Row label="Delivery" products={products}>{(p) => deliveryText(p.tmt.delivery)}</Row>

              <Group title="Weight of one bar" span={products.length + 1} />
              <Row label="Length" products={products}>{(p) => `${p.tmt.barLengthM} m`}</Row>
              {sizes.map((mm) => (
                <Row key={mm} label={<>{mm} mm<span className="sr-only"> bar</span></>} products={products}>
                  {(p) => {
                    const size = findSize(p.tmt, mm);
                    return size ? `${size.kgPerBar} kg` : missing;
                  }}
                </Row>
              ))}
            </tbody>
          </table>

          {products.length < MAX_COMPARED && unused.length > 0 && (
            <button
              type="button" onClick={() => onChange([...ids, unused[0].id])}
              className="mx-4 mt-5 inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-navy-950 transition-colors hover:bg-slate-50 active:scale-[0.98] cursor-pointer lg:mx-6"
            >
              <PlusIcon className="h-4 w-4" strokeWidth={2.4} />
              Add a third brand
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
