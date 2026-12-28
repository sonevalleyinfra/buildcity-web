import { useMemo, useState } from "react";
import { useAdmin } from "../../context/AdminContext";
import { useAlert } from "../../context/AlertContext";
import { cleanProductImage } from "../../utils/productImage";
import { isLoose, readSizeRates, sizeText } from "../../utils/steelPricing";
import { browseMaster, productIssues, tidy } from "../../utils/masterCatalog";
import SearchField from "../../components/ui/SearchField";
import { AlertIcon, PlusIcon } from "../../components/ui/Icons";
import MasterProductForm from "./MasterProductForm";

function Chip({ active, count, onClick, children }) {
  const on = "border-navy-950 bg-navy-950 text-white";
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer ${
        active ? on : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
      }`}
    >
      {children}
      <span className={`tabular-nums ${active ? "text-white/75" : "text-slate-500"}`}>{count}</span>
    </button>
  );
}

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

function ProductRow({ product: p, issues, deleting, onEdit, onDelete }) {
  const details = [...new Set([p.brand, p.type, p.grade].map(tidy).filter(Boolean))].join(" · ");
  const sizes = sizesText(p.customPacks);
  return (
    <li className="flex flex-col gap-3 px-4 py-3 hover:bg-slate-50 sm:flex-row sm:items-center sm:px-5" data-testid="master-row">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <img
          src={cleanProductImage(p)}
          alt=""
          loading="lazy"
          className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 object-cover"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = cleanProductImage(null, p.categoryName, p.name);
          }}
        />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-navy-950 break-words">{tidy(p.name)}</p>
          <p className="text-xs text-slate-600 break-words">{details}</p>
          {sizes && <p className="text-xs text-slate-500 break-words">Sizes: {sizes}</p>}
          {issues.map((issue) => (
            <p key={issue} className="mt-1 flex items-start gap-1.5 text-xs font-medium text-amber-800">
              <AlertIcon className="mt-px h-3.5 w-3.5 shrink-0" />
              <span>{issue}</span>
            </p>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between gap-4 pl-15 sm:pl-0">
        <p className="text-sm font-semibold text-navy-950 tabular-nums sm:text-right">
          {Number(p.suggestedPrice) > 0 ? (
            <>
              {readSizeRates(p.customPacks) && <span className="text-xs font-normal text-slate-500">From </span>}
              ₹{Number(p.suggestedPrice).toLocaleString("en-IN")}
              <span className="text-xs font-normal text-slate-500"> / {tidy(p.unit)}</span>
            </>
          ) : (
            <span className="text-xs font-normal text-slate-500">No suggested price · {tidy(p.unit)}</span>
          )}
        </p>
        <div className="flex shrink-0 gap-1.5">
          <button type="button" onClick={onEdit} aria-label={`Edit ${tidy(p.name)}`} className="min-h-[40px] rounded-lg bg-slate-100 px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-200 cursor-pointer">
            Edit
          </button>
          <button type="button" onClick={onDelete} disabled={deleting} aria-label={`Delete ${tidy(p.name)}`} className="min-h-[40px] rounded-lg bg-rose-50 px-3 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50 cursor-pointer">
            {deleting ? "Deleting…" : "Delete"}
          </button>
        </div>
      </div>
    </li>
  );
}

// The shared catalogue vendors pick from: search, filter by category, and one form to add or edit
export default function MasterProducts() {
  const { masterProducts = [], productsLoading, removeMasterProduct } = useAdmin();
  const { showAlert, showConfirm } = useAlert();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [sub, setSub] = useState("");
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  // null: closed, "new": adding, a product: editing it
  const [open, setOpen] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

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

  const filtering = Boolean(query || category || showFlagged);
  const clear = () => {
    setQuery("");
    setCategory("");
    setSub("");
    setOnlyFlagged(false);
  };
  const chooseCategory = (name) => {
    setCategory(name);
    setSub("");
  };
  // A chosen category stays on screen, at 0, when the search finds nothing in it
  const categories = category && !view.categories.some((c) => c.name === category) ? [...view.categories, { name: category, count: 0 }] : view.categories;

  const remove = (p) =>
    showConfirm({
      title: "Delete Product?",
      message: `"${tidy(p.name)}" can be deleted only if no vendor lists it.`,
      type: "danger",
      confirmText: "Yes, Delete",
      cancelText: "Cancel",
      onConfirm: async () => {
        setDeletingId(p.id);
        try {
          await removeMasterProduct(p.id);
          showAlert({ title: "Product deleted", message: `"${tidy(p.name)}" has been removed.`, type: "success" });
        } catch (err) {
          showAlert({ title: "Not deleted", message: err.message, type: "error" });
        } finally {
          setDeletingId(null);
        }
      },
    });

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="space-y-3 rounded-t-2xl border-b border-slate-200 bg-slate-50/50 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-navy-950 sm:text-lg">Master products</h2>
            <p className="text-xs text-slate-500">The shared catalog vendors pick from when they list products.</p>
          </div>
          <button type="button" onClick={() => setOpen("new")} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700 cursor-pointer">
            <PlusIcon className="h-4 w-4" /> New product
          </button>
        </div>
        <SearchField value={query} onChange={setQuery} onSubmit={(e) => e.preventDefault()} placeholder="Search name, brand, type or size…" />
        <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0" role="group" aria-label="Category">
          <Chip active={!category} count={view.total} onClick={() => chooseCategory("")}>All</Chip>
          {categories.map((c) => (
            <Chip key={c.name} active={category === c.name} count={c.count} onClick={() => chooseCategory(c.name)}>{c.name}</Chip>
          ))}
          {flagged.size > 0 && (
            <Chip active={showFlagged} count={view.toCheck} onClick={() => setOnlyFlagged((v) => !v)}>
              <AlertIcon className="h-4 w-4" /> Needs checking
            </Chip>
          )}
        </div>
        {view.subs.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0" role="group" aria-label="Sub-category">
            <Chip active={!sub} count={view.subs.reduce((n, s) => n + s.count, 0)} onClick={() => setSub("")}>All {category}</Chip>
            {view.subs.map((s) => (
              <Chip key={s.name} active={sub === s.name} count={s.count} onClick={() => setSub(s.name)}>{s.name}</Chip>
            ))}
          </div>
        )}
        {view.corrected && <p className="text-xs text-slate-600">Nothing for “{query}”. Showing “{view.corrected}”.</p>}
      </div>

      {productsLoading && masterProducts.length === 0 ? (
        <div className="space-y-3 p-5" aria-label="Loading products">
          {[1, 2, 3, 4].map((n) => <div key={n} className="h-12 rounded-lg bg-slate-100" />)}
        </div>
      ) : view.shown === 0 ? (
        <div className="space-y-3 p-10 text-center">
          <p className="text-sm text-slate-600">{filtering ? "No products match." : "No master products yet."}</p>
          {filtering && (
            <button type="button" onClick={clear} className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
              Clear search and filters
            </button>
          )}
        </div>
      ) : (
        view.groups.map((g) => (
          <section key={g.name} aria-label={g.name}>
            <h3 className="flex items-baseline gap-2 border-y border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-navy-950 sm:px-5">
              {g.name} <span className="font-medium text-slate-500 tabular-nums">{g.count}</span>
            </h3>
            <ul className="divide-y divide-slate-100">
              {g.items.map((p) => (
                <ProductRow key={p.id} product={p} issues={flagged.get(p.id) || []} deleting={deletingId === p.id} onEdit={() => setOpen(p)} onDelete={() => remove(p)} />
              ))}
            </ul>
          </section>
        ))
      )}

      {open && <MasterProductForm product={open === "new" ? null : open} startCategory={category} onClose={() => setOpen(null)} />}
    </div>
  );
}
