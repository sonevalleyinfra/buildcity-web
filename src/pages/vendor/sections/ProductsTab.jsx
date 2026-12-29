import { Doubts, ListingPrice, ProductRowSkeleton, ProductThumb, stockText } from "../../../components/listing/ListingParts";
import ColorantRatesCard from "../../../components/paint/ColorantRatesCard";
import { isTintablePaint } from "../../../utils/colorantRates";
import { countLabel } from "../../../utils/priceDisplay";
import { cx } from "../ui/format";
import { BadgeCheckIcon, PackageIcon, PlusIcon, SearchIcon } from "../ui/icons";
import { ApprovalBadge, Button, Card, Chip, ChipRow, EmptyState, PageHeader, SearchField } from "../ui/primitives";
import { isDisabled, listingStatus, reviewStatus } from "../utils/listingState";

function ProductRow({ product, problem, image, isSwitching, onSwitch, onEdit }) {
  const off = isDisabled(product);
  const about = [product.brand, product.grade, product.tmt || product.paint ? "" : product.unit].filter(Boolean).join(", ");
  // Only an approved one can be switched off: one in review or rejected is not on sale anyway
  const canSwitch = reviewStatus(product) === "APPROVED";
  return (
    // The whole row opens the listing through a button behind the content, so the other button can sit on top
    <li
      data-testid="vendor-product"
      className={cx("group relative grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2.5 px-4 py-4 transition-colors hover:bg-cement-50 sm:px-5 lg:grid-cols-[auto_minmax(0,5fr)_minmax(0,6fr)_auto] lg:items-center lg:gap-x-5", off && "bg-cement-50/70")}
    >
      <button type="button" onClick={() => onEdit(product)} aria-label={`Edit ${product.name}`} className="absolute inset-0 cursor-pointer" />
      <ProductThumb {...image} alt="" className={cx("pointer-events-none relative h-12 w-12", off && "opacity-60 grayscale")} />
      <div className="pointer-events-none relative min-w-0">
        <p className="break-words text-[15px] font-semibold leading-snug text-navy-950">{product.name}</p>
        {about && <p className="mt-0.5 text-[13px] leading-snug text-slate-600">{about}</p>}
      </div>
      <div className="pointer-events-none relative col-span-2 min-w-0 lg:col-span-1">
        <ListingPrice listing={product} />
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <ApprovalBadge status={listingStatus(product)} />
          {!off && <span className="text-[13px] tabular-nums text-slate-600">{stockText(product)}</span>}
        </div>
        {problem && <Doubts texts={problem.texts} />}
      </div>
      <div className="pointer-events-none relative col-span-2 flex gap-2 lg:col-span-1">
        {/* The row itself opens the form; this only says so */}
        <span aria-hidden="true" className="flex h-11 flex-1 items-center justify-center rounded-xl bg-white px-4 text-sm font-semibold text-slate-800 ring-1 ring-inset ring-slate-200 lg:h-10 lg:flex-none">Edit</span>
        {canSwitch && (
          <Button variant={off ? "success" : "secondary"} disabled={isSwitching} onClick={() => onSwitch(product, off)} aria-label={`${off ? "Enable" : "Disable"} ${product.name}`} className="pointer-events-auto h-11 flex-1 lg:h-10 lg:flex-none">
            {off ? "Enable" : "Disable"}
          </Button>
        )}
      </div>
    </li>
  );
}

/** view: useVendorProducts(). imageFor(product) gives { src, fallback }; switchingId: the product being switched on or off */
export default function ProductsTab({ view, vendorId, loading, imageFor, switchingId, onSwitch, onEdit, onAdd, onColorantSaved }) {
  const { vendorProducts, shown, problems, categories, filter, setFilter, search, setSearch, hideDisabled, setHideDisabled, hiddenCount } = view;
  const disabledCount = vendorProducts.filter(isDisabled).length;
  const tintablePaints = vendorProducts.filter(isTintablePaint);
  const addButton = (label, props) => <Button onClick={onAdd} {...props}><PlusIcon className="h-4 w-4" strokeWidth={2.25} />{label}</Button>;

  return (
    <div>
      <PageHeader title="Products" subtitle={`${countLabel(vendorProducts.length, "product")} in your shop`} actions={<span className="md:hidden">{addButton("Add", { size: "sm" })}</span>} />
      {tintablePaints.length > 0 && (
        <ColorantRatesCard vendorId={vendorId} paintProducts={tintablePaints} onSaved={onColorantSaved} />
      )}
      {vendorProducts.length > 0 && (
        <div className="mb-4 space-y-3">
          <SearchField value={search} onChange={setSearch} placeholder="Search name, brand or grade" />
          <ChipRow>
            <Chip active={filter === "ALL"} count={vendorProducts.length} onClick={() => setFilter("ALL")}>All</Chip>
            {(problems.size > 0 || filter === "FIX") && <Chip active={filter === "FIX"} count={problems.size} dot="bg-amber-400" onClick={() => setFilter("FIX")}>To fix</Chip>}
            {categories.length > 1 && categories.map((cat) => <Chip key={cat.name} active={filter === cat.name} count={cat.count} onClick={() => setFilter(cat.name)}>{cat.name}</Chip>)}
          </ChipRow>
          {disabledCount > 0 && (
            <Button variant="secondary" size="sm" aria-pressed={hideDisabled} onClick={() => setHideDisabled(!hideDisabled)}>
              {hideDisabled ? "Show" : "Hide"} disabled products ({disabledCount})
            </Button>
          )}
        </div>
      )}

      <Card className="overflow-hidden">
        {loading && vendorProducts.length === 0 ? (
          <div className="divide-y divide-slate-100">{[0, 1, 2, 3].map((n) => <ProductRowSkeleton key={n} />)}</div>
        ) : vendorProducts.length === 0 ? (
          <EmptyState icon={PackageIcon} title="No products yet" description="Pick what you sell from the BuildCity catalogue and set your price." action={addButton("Add product")} />
        ) : shown.length === 0 && filter === "FIX" && !search.trim() ? (
          <EmptyState icon={BadgeCheckIcon} title="Nothing to fix" description="Prices, rates and stock look right." action={<Button variant="secondary" onClick={() => setFilter("ALL")}>All products</Button>} />
        ) : shown.length === 0 ? (
          <EmptyState
            icon={SearchIcon} title="No matching products" description={hiddenCount > 0 ? `${hiddenCount} disabled ${hiddenCount === 1 ? "product is" : "products are"} hidden.` : undefined}
            action={<Button variant="secondary" onClick={() => { setFilter("ALL"); setSearch(""); }}>All products</Button>}
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {shown.map((p) => <ProductRow key={p.id} product={p} problem={problems.get(p.id)} image={imageFor(p)} isSwitching={switchingId === p.id} onSwitch={onSwitch} onEdit={onEdit} />)}
          </ul>
        )}
      </Card>
    </div>
  );
}
