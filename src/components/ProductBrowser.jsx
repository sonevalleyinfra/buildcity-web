import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronDownIcon } from "./ui/Icons";
import ProductGrid from "./ui/ProductGrid";
import { useRegion } from "../context/RegionContext";
import { SORTS, sortProducts } from "../utils/browse";
import { chosenCategory, withChoice } from "../utils/categoryChoice";
import { subCategoryCounts, subCategoryOf } from "../utils/categoryMarts";
import { countLabel } from "../utils/priceDisplay";

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * One category's products, with its kinds ("PPC", "OPC 43") to narrow them down and a sort.
 * Both choices are kept in the address, so Back from a product, a refresh or a shared link returns to them.
 */
export default function ProductBrowser({ products }) {
  const [params, setParams] = useSearchParams();
  const { region } = useRegion();
  const kinds = useMemo(() => subCategoryCounts(products), [products]);
  const kind = kinds.find((k) => same(k.name, chosenCategory(params).sub))?.name || "All";
  const sort = SORTS.find((s) => s.value === params.get("sort"))?.value || "";
  const shown = useMemo(
    () => sortProducts(kind === "All" ? products : products.filter((p) => same(subCategoryOf(p), kind)), sort),
    [products, kind, sort]
  );
  const choose = (choice) => setParams(withChoice(params, choice), { replace: true });

  return (
    <div className="space-y-4 lg:space-y-6">
      <div className="space-y-3">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <p role="status" className="text-sm text-slate-600 tabular-nums lg:text-[15px]">{countLabel(shown.length, "product")} in {region?.name || "your district"}</p>
          {products.length > 2 && (
            <label className="relative shrink-0">
              <span className="sr-only">Sort products</span>
              <select
                value={sort}
                onChange={(e) => choose({ sort: e.target.value })}
                className="h-11 cursor-pointer appearance-none rounded-xl bg-white pl-3.5 pr-9 text-sm font-semibold text-navy-950 ring-1 ring-inset ring-cement-200 transition-colors hover:bg-cement-50"
              >
                {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
              <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            </label>
          )}
        </div>
        {kinds.length > 1 && (
          <div role="group" aria-label="Sub-categories" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-px sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0">
            {[{ name: "All", count: products.length }, ...kinds].map((k) => (
              <button
                key={k.name}
                type="button"
                aria-pressed={kind === k.name}
                onClick={() => choose({ sub: k.name })}
                className="h-10 shrink-0 cursor-pointer select-none whitespace-nowrap rounded-full bg-cement-100 px-4 text-sm font-semibold text-navy-950 transition-colors hover:bg-cement-200 active:scale-[0.98] aria-pressed:bg-navy-950 aria-pressed:text-white"
              >
                {k.name} <span className="font-normal opacity-70 tabular-nums">{k.count}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <ProductGrid products={shown} />
    </div>
  );
}
