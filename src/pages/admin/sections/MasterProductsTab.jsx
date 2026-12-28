import { useMemo, useState } from "react";
import { ProductRowSkeleton } from "../../../components/listing/ListingParts";
import { RowButton } from "../../../components/staff/StaffRow";
import { AlertIcon, PackageIcon } from "../../../components/ui/Icons";
import { useAdmin } from "../../../context/AdminContext";
import { useAlert } from "../../../context/AlertContext";
import { browseMaster, productIssues, tidy } from "../../../utils/masterCatalog";
import { countLabel, rupees } from "../../../utils/priceDisplay";
import { cleanProductImage } from "../../../utils/productImage";
import { isLoose, readSizeRates, sizeText } from "../../../utils/steelPricing";
import useSaveAction from "../../../utils/useSaveAction";
import { PlusIcon } from "../../vendor/ui/icons";
import { Button, Card, Chip, ChipRow, EmptyState, PageHeader, SearchField } from "../../vendor/ui/primitives";
import MasterProductForm from "../master/MasterProductForm";

const sizesText = (customPacks) => {
  const rates = readSizeRates(customPacks);
  if (rates) {
    return isLoose(rates)
      ? rates.sizes.map((s) => sizeText("CFT", s.mm) || "Loose, one rate").join(", ")
      : `${rates.sizes.map((s) => s.mm).join(", ")} mm`;
  }
  const packs = customPacks?.availablePackSizes;
  return (Array.isArray(packs) && packs.join(", ")) || customPacks?.diameter || customPacks?.tileSize || customPacks?.pipeSize || "";
};

function Row({ product: p, issues, busy, onEdit, onDelete }) {
  const name = tidy(p.name);
  const price = Number(p.suggestedPrice);
  const hasRates = (readSizeRates(p.customPacks)?.sizes.length || 0) > 1;
  return (
    <li data-testid="master-row" className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-3 px-4 py-4 sm:px-5 lg:grid-cols-[auto_minmax(0,1fr)_11rem_auto] lg:items-center lg:gap-x-5">
      <img
        src={cleanProductImage(p)} alt="" loading="lazy" className="h-14 w-14 rounded-xl bg-cement-100 object-cover"
        onError={(e) => {
          e.currentTarget.onerror = null;
          e.currentTarget.src = cleanProductImage(null, p.categoryName, p.name);
        }}
      />
      <div className="min-w-0">
        <p className="break-words text-[15px] font-semibold leading-snug text-navy-950">{name}</p>
        <p className="mt-0.5 break-words text-[13px] leading-snug text-slate-600">{[...new Set([p.brand, p.type, p.grade].map(tidy).filter(Boolean))].join(", ")}</p>
        {sizesText(p.customPacks) && <p className="mt-0.5 break-words text-[13px] text-slate-600">Sizes: {sizesText(p.customPacks)}</p>}
        {issues.map((issue) => <p key={issue} className="mt-1.5 flex items-start gap-1.5 text-[13px] font-medium leading-snug text-amber-800"><AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />{issue}</p>)}
      </div>
      <p className="col-start-2 text-[15px] font-semibold tabular-nums text-navy-950 lg:col-start-auto lg:text-right">
        {price > 0 ? <>{hasRates && <span className="text-[13px] font-normal text-slate-600">from </span>}₹{rupees(price)}<span className="text-[13px] font-normal text-slate-600"> / {tidy(p.unit)}</span></> : <span className="text-[13px] font-normal text-slate-600">No suggested price, {tidy(p.unit)}</span>}
      </p>
      <div className="col-start-2 flex gap-2 lg:col-start-auto">
        <RowButton onClick={onEdit} aria-label={`Edit ${name}`}>Edit</RowButton>
        <RowButton tone="delete" disabled={busy !== null} working={busy === p.id} onClick={onDelete} aria-label={`Delete ${name}`}>Delete</RowButton>
      </div>
    </li>
  );
}

/** The catalogue every shop chooses from: found by search and category, with what looks wrong. say(text) shows what was done. */
export default function MasterProductsTab({ say }) {
  const { masterProducts, productsLoading, removeMasterProduct } = useAdmin();
  const { showConfirm } = useAlert();
  const { busy, run } = useSaveAction();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [sub, setSub] = useState("");
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [open, setOpen] = useState(null); // "new", or the product being changed

  const flagged = useMemo(() => {
    const map = new Map();
    for (const p of masterProducts) {
      const issues = productIssues(p, masterProducts);
      if (issues.length > 0) map.set(p.id, issues);
    }
    return map;
  }, [masterProducts]);
  const showFlagged = onlyFlagged && flagged.size > 0;
  const view = useMemo(
    () => browseMaster(masterProducts, { query, category, sub, flagged, onlyFlagged: showFlagged }),
    [masterProducts, query, category, sub, showFlagged, flagged]
  );

  const chooseCategory = (name) => {
    setCategory(name);
    setSub("");
  };
  const clear = () => {
    setQuery("");
    chooseCategory("");
    setOnlyFlagged(false);
  };
  // A chosen category stays on screen, at 0, when the search finds nothing in it
  const categories = category && !view.categories.some((c) => c.name === category) ? [...view.categories, { name: category, count: 0 }] : view.categories;

  const remove = (p) =>
    showConfirm({
      title: `Delete ${tidy(p.name)}?`,
      message: "This works only while no shop lists it.",
      type: "error",
      confirmText: "Delete",
      cancelText: "Keep",
      onConfirm: async () => {
        if (await run(p.id, () => removeMasterProduct(p.id), "Not deleted")) say(`${tidy(p.name)} is deleted.`);
      },
    });
  const newButton = <Button size="sm" onClick={() => setOpen("new")}><PlusIcon className="h-4 w-4" strokeWidth={2.25} />New product</Button>;

  return (
    <div>
      <PageHeader title="Master products" subtitle={`${countLabel(masterProducts.length, "product")} every shop can choose from. Shops set their own prices.`} actions={newButton} />
      <div className="space-y-3">
        <SearchField value={query} onChange={setQuery} placeholder="Search name, brand, type or size" />
        <div role="group" aria-label="Category">
          <ChipRow>
            <Chip active={!category && !showFlagged} count={view.total} onClick={() => { chooseCategory(""); setOnlyFlagged(false); }}>All</Chip>
            {flagged.size > 0 && <Chip active={showFlagged} count={view.toCheck} dot="bg-amber-500" onClick={() => setOnlyFlagged((v) => !v)}>Needs checking</Chip>}
            {categories.map((c) => <Chip key={c.name} active={category === c.name} count={c.count} onClick={() => chooseCategory(c.name)}>{c.name}</Chip>)}
          </ChipRow>
        </div>
        {view.subs.length > 1 && (
          <div role="group" aria-label="Sub-category">
            <ChipRow>
              <Chip active={!sub} count={view.subs.reduce((n, s) => n + s.count, 0)} onClick={() => setSub("")}>All {category}</Chip>
              {view.subs.map((s) => <Chip key={s.name} active={sub === s.name} count={s.count} onClick={() => setSub(s.name)}>{s.name}</Chip>)}
            </ChipRow>
          </div>
        )}
        {view.corrected && <p className="text-sm text-slate-600">Nothing for “{query}”. Showing “{view.corrected}”.</p>}
      </div>

      <div className="mt-4 space-y-5">
        {productsLoading && masterProducts.length === 0 ? (
          <Card className="divide-y divide-slate-100 overflow-hidden" role="status" aria-label="Loading products">{[0, 1, 2, 3].map((n) => <ProductRowSkeleton key={n} />)}</Card>
        ) : view.shown === 0 ? (
          <Card>
            {masterProducts.length > 0 ? (
              <EmptyState icon={PackageIcon} title="No products match" action={<Button variant="secondary" onClick={clear}>Clear search and filters</Button>} />
            ) : (
              <EmptyState icon={PackageIcon} title="No master products yet" description="Shops can list only what is in this catalogue." action={newButton} />
            )}
          </Card>
        ) : (
          view.groups.map((g) => (
            <section key={g.name} aria-label={g.name}>
              <h2 className="mb-2 text-base font-semibold text-navy-950">{g.name} <span className="font-normal tabular-nums text-slate-600">{g.count}</span></h2>
              <Card className="overflow-hidden">
                <ul className="divide-y divide-slate-100">
                  {g.items.map((p) => <Row key={p.id} product={p} issues={flagged.get(p.id) || []} busy={busy} onEdit={() => setOpen(p)} onDelete={() => remove(p)} />)}
                </ul>
              </Card>
            </section>
          ))
        )}
      </div>
      {open && (
        <MasterProductForm
          product={open === "new" ? null : open} startCategory={category} onClose={() => setOpen(null)}
          onSaved={(name) => {
            say(open === "new" ? `${name} is added. Shops can list it now.` : `${name} is saved.`);
            setOpen(null);
          }}
        />
      )}
    </div>
  );
}
