/**
 * Dynamic brand filtering helpers and pill bar for Categories.jsx.
 * Works with any existing or newly added product brand in the catalog.
 */

export function matchesBrandFilter(product, targetBrand) {
  if (!targetBrand || targetBrand === "All") return true;
  const target = targetBrand.toLowerCase().trim();
  const prodBrand = (product?.brand || product?.masterProduct?.brand || "").toLowerCase().trim();
  const prodName = (product?.name || "").toLowerCase().trim();

  if (prodBrand) {
    if (prodBrand === target || prodBrand.includes(target) || target.includes(prodBrand)) {
      return true;
    }
  }
  return prodName.includes(target);
}

export function extractAvailableBrands(productsList = []) {
  const counts = new Map();
  const labels = new Map();

  productsList.forEach((p) => {
    const raw = (p?.brand || p?.masterProduct?.brand || "").trim();
    if (!raw || raw.toLowerCase() === "generic") return;
    const key = raw.toLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
    if (!labels.has(key)) labels.set(key, raw);
  });

  return Array.from(counts.entries())
    .map(([key, count]) => ({ name: labels.get(key), count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export default function BrandFilterPills({ brands = [], activeBrand = "All", onSelectBrand }) {
  const hasActiveBrand = activeBrand && activeBrand !== "All";
  if (brands.length === 0 && !hasActiveBrand) return null;

  const list = [...brands];
  if (
    hasActiveBrand &&
    !list.some((b) => b.name.toLowerCase() === activeBrand.toLowerCase())
  ) {
    list.unshift({ name: activeBrand, count: 0 });
  }

  return (
    <div
      className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 px-0.5"
      role="tablist"
      aria-label="Brands"
    >
      <span className="text-[11px] font-semibold text-slate-400 shrink-0 pr-0.5">
        Brands:
      </span>
      <button
        type="button"
        onClick={() => onSelectBrand("All")}
        className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 border ${
          !hasActiveBrand
            ? "bg-navy-950 text-white border-navy-950"
            : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
        }`}
      >
        All Brands
      </button>
      {list.map((b) => {
        const isActive =
          hasActiveBrand &&
          (b.name.toLowerCase() === activeBrand.toLowerCase() ||
            b.name.toLowerCase().includes(activeBrand.toLowerCase()) ||
            activeBrand.toLowerCase().includes(b.name.toLowerCase()));
        return (
          <button
            key={b.name}
            type="button"
            onClick={() => onSelectBrand(isActive ? "All" : b.name)}
            className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 border ${
              isActive
                ? "bg-orange-50 text-brand-700 border-brand-400"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {b.name}
            {b.count > 0 ? ` (${b.count})` : ""}
          </button>
        );
      })}
    </div>
  );
}
