import { sellableTins, tinLabel } from "../../../utils/paintPricing";
import { PackageIcon, SearchIcon, PlusIcon, ChevronRightIcon } from "../ui/icons";
import { PageHeader, Chip, ChipRow, SearchField, Card, EmptyState, Button, ApprovalBadge } from "../ui/primitives";
import { cx, inr } from "../ui/format";
import { isDisabled, listingStatus } from "../utils/listingState";
import { getCategorySpec } from "../../../utils/categoryAttributes";
import { formatQty, isLoose, sellableSizes, sizeText } from "../../../utils/steelPricing";

export function ProductThumb({ src, fallback, alt, className = "h-12 w-12" }) {
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={(e) => {
        e.currentTarget.onerror = null;
        e.currentTarget.src = fallback;
      }}
      className={cx("shrink-0 rounded-xl border border-slate-100 bg-slate-50 object-cover transition-transform duration-300 group-hover:scale-[1.04]", className)}
    />
  );
}

export function ProductRowSkeleton() {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <div className="vd-skeleton h-12 w-12 shrink-0 rounded-xl" />
      <div className="flex-1 space-y-2">
        <div className="vd-skeleton h-3.5 w-2/3 rounded" />
        <div className="vd-skeleton h-3 w-1/3 rounded" />
      </div>
    </div>
  );
}

function stockLabel({ stockQty, tmt, paint }) {
  const n = Number(stockQty) || 0;
  if (tmt && !tmt.ready) return { text: isLoose(tmt) ? "Set your rates" : "Set your TMT rates", cls: "text-amber-700 font-medium" };
  // Sand and gitti are supplied to order: no stock count (docs/rules.md 7.6)
  if (isLoose(tmt)) return { text: `Minimum ${formatQty("CFT", tmt.minQty)}`, cls: "text-slate-600" };
  return n > 0 ? { text: `${tmt ? formatQty(tmt.sellBy, n) : `${n.toLocaleString("en-IN")}${paint ? " litres" : ""}`} in stock`, cls: "text-emerald-700" } : { text: "Out of stock", cls: "text-brand-700 font-medium" };
}

/** Disable / Enable, for approved products only: one in review or rejected is not on sale anyway */
function SwitchButton({ product, busy, onSwitch, className = "" }) {
  if ((product.approvalStatus || "APPROVED") !== "APPROVED") return null;
  const off = isDisabled(product);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => onSwitch(product, off)}
      aria-label={`${off ? "Enable" : "Disable"} ${product.name}`}
      className={cx(
        "pointer-events-auto relative z-10 h-9 items-center justify-center rounded-lg px-3 text-xs font-semibold ring-1 ring-inset transition-colors cursor-pointer disabled:cursor-wait disabled:opacity-50",
        off ? "bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50 hover:text-slate-900",
        className
      )}
    >
      {off ? "Enable" : "Disable"}
    </button>
  );
}

function ProductRow({ product, index = 0, imageFor, onEdit, busy, onSwitch }) {
  const off = isDisabled(product);
  const img = imageFor(product);
  const stock = stockLabel(product);
  const price = Number(product.price) || 0;
  const mrp = Number(product.mrp) || 0;
  const spec = getCategorySpec(product.categoryName || product.category);
  const gradeLabel = spec.gradeLabel ? spec.gradeLabel.split("/")[0].trim() : "Grade";
  const gradeMeta = product.grade ? `${gradeLabel}: ${product.grade}` : null;
  const sizes = product.tmt ? sellableSizes(product.tmt).map((s) => sizeText(product.tmt.sellBy, s.mm).replace(" mm", "")).filter(Boolean).join(", ") : "";
  const meta = [product.brand, gradeMeta, product.tmt ? sizes && `${sizes} mm` : product.paint ? sellableTins(product.paint).map((s) => tinLabel(s.ml)).join(", ") : product.unit].filter(Boolean).join(" · ");

  return (
    // The whole row opens the listing through a button behind the content, so the Disable button can sit on top
    <div
      style={{ "--i": index }}
      data-testid="vendor-product"
      className={cx(
        "group relative grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-brand-50/40 md:grid-cols-[auto_minmax(0,1fr)_8rem_8rem_6rem_5rem_1.25rem] md:gap-4 sm:px-5",
        off && "bg-slate-50/70"
      )}
    >
      <button type="button" onClick={() => onEdit(product)} aria-label={`Edit ${product.name}`} className="absolute inset-0 cursor-pointer active:bg-brand-50/70" />
      <ProductThumb src={img.src} fallback={img.fallback} alt="" className={cx("pointer-events-none relative h-12 w-12", off && "opacity-60 grayscale")} />

      <div className="pointer-events-none relative min-w-0">
        <p className="truncate text-sm font-medium text-slate-900">{product.name}</p>
        {meta && (
          <p className="mt-0.5 truncate text-xs text-slate-500">
            {product.brand && <span className="font-medium text-brand-700">{product.brand}</span>}
            {product.brand ? meta.slice(String(product.brand).length) : meta}
          </p>
        )}
        <div className="mt-1 flex items-center gap-2 md:hidden">
          <ApprovalBadge status={listingStatus(product)} />
          {!off && <span className={cx("text-xs", stock.cls)}>{stock.text}</span>}
        </div>
      </div>

      {/* Phone: price on the right */}
      <div className="pointer-events-none relative text-right md:hidden">
        <p className="text-sm font-semibold tabular-nums text-slate-900">
          {((product.tmt && sellableSizes(product.tmt).length > 1) || sellableTins(product.paint).length > 1) && <span className="text-xs font-normal text-slate-500">From </span>}
          {inr(price)}
          {product.tmt && <span className="text-xs font-normal text-slate-500">/{product.unit}</span>}
        </p>
        {mrp > price && (
          <p className="mt-0.5 flex items-center justify-end gap-1 text-xs tabular-nums">
            <span className="text-slate-400 line-through">{inr(mrp)}</span>
            <span className="rounded bg-emerald-50 px-1 font-semibold text-emerald-700">{Math.round(((mrp - price) / mrp) * 100)}%</span>
          </p>
        )}
        <SwitchButton product={product} busy={busy} onSwitch={onSwitch} className="mt-1.5 inline-flex" />
      </div>

      {/* Desktop columns */}
      <div className="pointer-events-none relative hidden md:block">
        <p className="text-sm font-semibold tabular-nums text-slate-900">
          {((product.tmt && sellableSizes(product.tmt).length > 1) || sellableTins(product.paint).length > 1) && <span className="text-xs font-normal text-slate-500">From </span>}
          {inr(price)}
          <span className="font-normal text-slate-400"> / {product.unit || "unit"}</span>
        </p>
        {mrp > price && (
          <p className="text-xs tabular-nums text-slate-400">
            <span className="line-through">{inr(mrp)}</span>
            <span className="ml-1.5 rounded bg-emerald-50 px-1 font-semibold text-emerald-700">{Math.round(((mrp - price) / mrp) * 100)}% off</span>
          </p>
        )}
      </div>
      <p className={cx("pointer-events-none relative hidden text-sm md:block", stock.cls, off && "opacity-60")}>{stock.text}</p>
      <div className="pointer-events-none relative hidden md:block">
        <ApprovalBadge status={listingStatus(product)} />
      </div>
      <div className="pointer-events-none relative hidden md:block">
        <SwitchButton product={product} busy={busy} onSwitch={onSwitch} className="inline-flex" />
      </div>
      <ChevronRightIcon className="pointer-events-none relative hidden h-4 w-4 text-slate-300 transition-[color,transform] duration-200 group-hover:translate-x-0.5 group-hover:text-brand-500 md:block" />
    </div>
  );
}

export default function ProductsTab({
  products,
  displayedProducts,
  loading,
  categories,
  categoryFilter,
  onCategoryFilterChange,
  search,
  onSearchChange,
  imageFor,
  hiddenCount = 0,
  hideDisabled,
  onHideDisabledChange,
  switchingId,
  onSwitch,
  onEdit,
  onAddProduct,
}) {
  const disabledCount = products.filter(isDisabled).length;
  const countFor = (cat) =>
    products.filter((p) => p.categoryId === cat.id || (p.categoryName || "").toLowerCase() === cat.name.toLowerCase()).length;
  const categoryChips = categories.map((c) => ({ ...c, count: countFor(c) })).filter((c) => c.count > 0);
  const isSelected = (cat) => categoryFilter === cat.id || categoryFilter.toLowerCase() === cat.name.toLowerCase();

  const addButton = (
    <Button size="sm" onClick={onAddProduct}>
      <PlusIcon className="h-4 w-4" strokeWidth={2.25} />
      Add
    </Button>
  );

  return (
    <div>
      <PageHeader title="Products" subtitle={`${products.length} listed${disabledCount > 0 ? ` · ${disabledCount} disabled` : ""}`} actions={<span className="md:hidden">{addButton}</span>} />

      {products.length > 0 && (
        <div className="mb-4 space-y-3">
          <SearchField value={search} onChange={onSearchChange} placeholder="Search name, brand or grade" />
          {categoryChips.length > 1 && (
            <ChipRow>
              <Chip active={categoryFilter === "ALL"} count={products.length} onClick={() => onCategoryFilterChange("ALL")}>
                All
              </Chip>
              {categoryChips.map((cat) => (
                <Chip key={cat.id || cat.name} active={isSelected(cat)} count={cat.count} onClick={() => onCategoryFilterChange(cat.id || cat.name)}>
                  {cat.name}
                </Chip>
              ))}
            </ChipRow>
          )}
          {disabledCount > 0 && (
            <Button variant="secondary" size="sm" aria-pressed={hideDisabled} onClick={() => onHideDisabledChange(!hideDisabled)}>
              {hideDisabled ? "Show" : "Hide"} disabled products ({disabledCount})
            </Button>
          )}
        </div>
      )}

      <Card className="overflow-hidden">
        {loading && products.length === 0 ? (
          <div className="divide-y divide-slate-100">
            {[0, 1, 2, 3].map((n) => (
              <ProductRowSkeleton key={n} />
            ))}
          </div>
        ) : products.length === 0 ? (
          <EmptyState
            icon={PackageIcon}
            tone="bg-slate-100 text-slate-600"
            title="No products yet"
            description="Pick products from the BuildCity catalogue and set your price."
            action={
              <Button onClick={onAddProduct}>
                <PlusIcon className="h-4 w-4" strokeWidth={2.25} />
                Add product
              </Button>
            }
          />
        ) : displayedProducts.length === 0 ? (
          <EmptyState
            icon={SearchIcon}
            title="No matching products"
            description={hiddenCount > 0 ? `${hiddenCount} disabled ${hiddenCount === 1 ? "product is" : "products are"} hidden.` : undefined}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  onCategoryFilterChange("ALL");
                  onSearchChange("");
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <>
            <div className="hidden grid-cols-[3rem_minmax(0,1fr)_8rem_8rem_6rem_5rem_1.25rem] gap-4 border-b border-slate-100 bg-slate-50/60 px-5 py-2.5 text-xs font-medium text-slate-500 md:grid">
              <span />
              <span>Product</span>
              <span>Price</span>
              <span>Stock</span>
              <span>Status</span>
              <span />
              <span />
            </div>
            <div className="vd-stagger divide-y divide-slate-100">
              {displayedProducts.map((p, idx) => (
                <ProductRow key={p.id} index={idx} product={p} imageFor={imageFor} onEdit={onEdit} busy={switchingId === p.id} onSwitch={onSwitch} />
              ))}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
