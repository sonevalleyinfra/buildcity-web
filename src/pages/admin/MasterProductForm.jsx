import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { useAdmin } from "../../context/AdminContext";
import { useAlert } from "../../context/AlertContext";
import { getCategorySpec } from "../../utils/categoryAttributes";
import { cementDetails, checkMasterDraft, masterDraft, productIssues, tidy } from "../../utils/masterCatalog";
import { readSizeRates } from "../../utils/steelPricing";
import TmtSizeEditor from "../../components/tmt/TmtSizeEditor";
import { emptyRatesFor } from "../../components/tmt/tmtDraft";
import { AlertIcon, CloseIcon, PlusIcon } from "../../components/ui/Icons";

const READY_PICTURES = [
  { label: "Cement", url: "/categories/cement.png" },
  { label: "Paint", url: "/categories/paints.png" },
  { label: "Steel", url: "/categories/steel.png" },
  { label: "Plumbing", url: "/categories/plumbing.png" },
  { label: "Tiles", url: "/categories/tiles.png" },
];
const MAX_PICTURES = 6;

const inputCls = "w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-navy-950 outline-none focus:border-brand-500";
const labelCls = "mb-1 block text-xs font-semibold text-navy-900";

// A text box with suggestions to tap; typing something else is allowed
function TextField({ label, value, onChange, suggestions = [], hint, ...input }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={labelCls}>{label}</label>
      <input id={id} type="text" value={value} onChange={(e) => onChange(e.target.value)} className={inputCls} {...input} />
      {suggestions.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={value === s}
              onClick={() => onChange(s)}
              className={`min-h-[32px] rounded-lg border px-2 text-xs font-medium cursor-pointer ${
                value === s ? "border-brand-300 bg-brand-50 font-semibold text-brand-700" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      )}
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function Pictures({ images, onChange }) {
  const rows = images.length > 0 ? images : [""];
  const set = (i, url) => onChange(rows.map((v, j) => (j === i ? url : v)));
  return (
    <fieldset className="space-y-2">
      <legend className={labelCls}>Pictures</legend>
      {rows.map((url, i) => (
        <div key={i} className="flex items-center gap-2">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-400">
            {url.trim() ? <img key={url} src={url.trim()} alt="" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = "none"; }} /> : i + 1}
          </div>
          <input
            type="text"
            inputMode="url"
            aria-label={i === 0 ? "Main picture address" : `Picture ${i + 1} address`}
            placeholder={i === 0 ? "Main picture, https://…" : "https://…"}
            value={url}
            onChange={(e) => set(i, e.target.value)}
            className={inputCls}
          />
          {(url || rows.length > 1) && (
            <button type="button" aria-label={`Remove picture ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))} className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer">
              <CloseIcon className="h-4 w-4" />
            </button>
          )}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-1.5">
        {rows.length < MAX_PICTURES && rows.every((r) => r.trim()) && (
          <button type="button" onClick={() => onChange([...rows, ""])} className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-navy-950 hover:bg-slate-50 cursor-pointer">
            <PlusIcon className="h-3.5 w-3.5" /> Add picture
          </button>
        )}
        {!rows[0].trim() && (
          <>
            <span className="text-xs text-slate-500">No photo yet? Use:</span>
            {READY_PICTURES.map((p) => (
              <button key={p.url} type="button" onClick={() => set(0, p.url)} className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer">
                {p.label}
              </button>
            ))}
          </>
        )}
      </div>
    </fieldset>
  );
}

// One form for a new master product and for editing one
export default function MasterProductForm({ product, startCategory = "", onClose }) {
  const { categories = [], subCategories = [], masterProducts = [], products = [], addMasterProduct, updateMasterProduct, addSubCategory } = useAdmin();
  const { showAlert } = useAlert();
  const [draft, setDraft] = useState(() => {
    const start = masterDraft(product);
    const cat = !product && categories.find((c) => c.name === startCategory);
    return cat ? { ...start, ...startOf(cat) } : start;
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const set = (patch) => {
    setDraft((d) => ({ ...d, ...patch }));
    setError("");
  };
  const category = categories.find((c) => c.id === draft.categoryId) || null;
  const spec = getCategorySpec(category?.name || "");
  const isCement = spec.categoryType === "cement";
  const subs = subCategories.filter(
    (s) => category && s.isActive !== false && (s.categoryId === category.id || tidy(s.categoryName).toLowerCase() === tidy(category.name).toLowerCase())
  );
  const subLabel = isCement ? "Cement type" : "Sub-category";
  const cement = isCement ? cementDetails(draft.subCategoryName) : null;
  // Type and grade are only asked when the sub-category doesn't settle them
  const asksDetails = !cement && !(isCement && subs.length > 0 && !draft.subCategoryName);
  const sizeRates = draft.customPacks?.sizeRates;
  // Once saved, a product priced by size stays that way: vendors' rates hang on it
  const savedBySize = Boolean(readSizeRates(product?.customPacks));

  // Brands already in this category come first, most used first, so one brand keeps one spelling
  const brandUse = {};
  for (const p of masterProducts) if (p.categoryId === draft.categoryId && tidy(p.brand)) brandUse[tidy(p.brand)] = (brandUse[tidy(p.brand)] || 0) + 1;
  const usedBrands = Object.keys(brandUse).sort((a, b) => brandUse[b] - brandUse[a] || a.localeCompare(b));
  const typed = tidy(draft.brand).toLowerCase();
  const brandChoices = [...new Set([...usedBrands, ...(spec.brandPresets || [])])];
  const brands = (typed && !brandChoices.some((b) => b.toLowerCase() === typed) ? brandChoices.filter((b) => b.toLowerCase().includes(typed)) : brandChoices).slice(0, 8);

  const checked = checkMasterDraft(draft, { category, subCategories: subs, hadImage: !product || masterDraft(product).images.length > 0 });
  const warnings = checked.value ? productIssues({ ...checked.value, id: product?.id }, masterProducts) : [];

  const chooseCategory = (id) => {
    const next = categories.find((c) => c.id === id);
    // The old category's sub-category, type, grade and unit don't fit the new one. Rates vendors already use stay.
    set(next ? { ...startOf(next), ...(savedBySize ? { customPacks: draft.customPacks } : {}) } : { categoryId: "" });
  };

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (checked.error) return setError(checked.error);
    setSaving(true);
    setError("");
    try {
      const value = { ...checked.value };
      // A typed sub-category is saved first, so the product is linked to it
      if (subs.length === 0 && value.subCategoryName) {
        const sub = await addSubCategory({ categoryId: category.id, name: value.subCategoryName });
        value.subCategoryId = sub.id;
        value.subCategoryName = sub.name;
      }
      if (product) {
        // Sizes are only sent when they changed: the server copies them onto every vendor's listing
        const { customPacks, ...edit } = value;
        const changed = JSON.stringify(customPacks) !== JSON.stringify(product.customPacks || null);
        await updateMasterProduct(product.id, changed ? { ...edit, customPacks: customPacks || {} } : edit);
      }
      else await addMasterProduct({ ...value, addedBy: "Admin" });
      onClose();
      showAlert({ title: product ? "Product updated" : "Product added", message: `"${checked.value.name}" is saved.`, type: "success" });
    } catch (err) {
      setError(`Not saved. ${err.message || err}`);
      setSaving(false);
    }
  };

  const packs = draft.customPacks?.availablePackSizes || [];
  const sizeWord = spec.tileSizes ? "tileSize" : "pipeSize";
  const nameSizes = spec.tileSizes || spec.pipeSizes || [];

  return createPortal(
    <div className="bc-fade-in fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 sm:items-center sm:p-4">
      <div role="dialog" aria-modal="true" aria-label={product ? "Edit master product" : "New master product"} className="bc-pop-in flex max-h-[94dvh] w-full max-w-2xl flex-col rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h3 className="text-base font-semibold text-navy-950">{product ? "Edit master product" : "New master product"}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-navy-950 cursor-pointer">
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="mp-category" className={labelCls}>Category</label>
                <select id="mp-category" value={draft.categoryId} onChange={(e) => chooseCategory(e.target.value)} className={inputCls}>
                  <option value="">Choose one</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              {category && (subs.length > 0 ? (
                <div>
                  <label htmlFor="mp-sub" className={labelCls}>{subLabel}</label>
                  <select id="mp-sub" value={draft.subCategoryName} onChange={(e) => set({ subCategoryName: e.target.value })} className={inputCls}>
                    <option value="">Choose one</option>
                    {draft.subCategoryName && !subs.some((s) => s.name === draft.subCategoryName) && <option>{draft.subCategoryName}</option>}
                    {subs.map((s) => <option key={s.id}>{s.name}</option>)}
                  </select>
                  {cement && <p className="mt-1 text-xs text-slate-500">Customers will read: {cement.type}{cement.grade !== cement.type && `, ${cement.grade}`}</p>}
                </div>
              ) : (
                <TextField
                  label={subLabel}
                  value={draft.subCategoryName}
                  onChange={(subCategoryName) => set({ subCategoryName })}
                  hint={`${category.name} has no sub-categories yet. What you type is added to it.`}
                />
              ))}
            </div>

            {category && (
              <>
                <TextField label="Product name" value={draft.name} onChange={(name) => set({ name })} placeholder={spec.titlePlaceholder} />
                {nameSizes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-slate-500">Add the size to the name:</span>
                    {nameSizes.map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => set({ name: draft.name.includes(size) ? draft.name : tidy(`${draft.name} ${size}`), customPacks: { ...draft.customPacks, [sizeWord]: size } })}
                        className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                )}
                <TextField label="Brand" value={draft.brand} onChange={(brand) => set({ brand })} suggestions={brands} />

                {asksDetails && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField label={`${spec.typeLabel} (optional)`} value={draft.type} onChange={(type) => set({ type })} suggestions={spec.typePresets} />
                    <TextField label={`${spec.gradeLabel} (optional)`} value={draft.grade} onChange={(grade) => set({ grade })} suggestions={spec.gradePresets} />
                  </div>
                )}

                {spec.availablePackSizes && (
                  <fieldset>
                    <legend className={labelCls}>Pack sizes this paint comes in</legend>
                    <div className="flex flex-wrap gap-2">
                      {spec.availablePackSizes.map((pack) => {
                        const on = packs.includes(pack);
                        return (
                          <label key={pack} className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3 text-xs font-semibold cursor-pointer ${on ? "border-navy-950 bg-slate-100 text-navy-950" : "border-slate-200 text-slate-600"}`}>
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={() => set({ customPacks: { ...draft.customPacks, availablePackSizes: on ? packs.filter((p) => p !== pack) : [...packs, pack] } })}
                              className="h-4 w-4 accent-brand-600"
                            />
                            {pack}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                )}

                {spec.sizePricing && !savedBySize && (
                  <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(sizeRates)}
                      onChange={(e) => {
                        const { sizeRates: _removed, ...rest } = draft.customPacks || {};
                        set({ customPacks: e.target.checked ? { ...rest, sizeRates: emptyRatesFor(spec) } : rest });
                      }}
                      className="mt-0.5 h-4 w-4 accent-brand-600"
                    />
                    <span>
                      <span className="block text-xs font-semibold text-navy-900">{spec.loosePricing ? "Sand or gitti, sold loose by the CFT" : "TMT bars, priced by thickness"}</span>
                      <span className="block text-xs text-slate-500">{spec.loosePricing ? "Turn off for packed goods such as bricks or blocks." : "Turn off for other steel such as binding wire or angles."}</span>
                    </span>
                  </label>
                )}
                {sizeRates ? (
                  <TmtSizeEditor
                    value={sizeRates}
                    onChange={(next) => set({ customPacks: { ...draft.customPacks, sizeRates: next } })}
                    sellByLocked={savedBySize && products.some((p) => p.masterProductId === product.id)}
                  />
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField label="Unit the price is for" value={draft.unit} onChange={(unit) => set({ unit })} suggestions={spec.unitPresets} />
                    <TextField
                      label="Suggested price (₹, optional)"
                      value={draft.suggestedPrice}
                      onChange={(suggestedPrice) => set({ suggestedPrice })}
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="any"
                      hint={`${draft.unit ? `For one ${tidy(draft.unit)}. ` : ""}Vendors set their own price.`}
                    />
                  </div>
                )}

                <Pictures images={draft.images} onChange={(images) => set({ images })} />

                <div>
                  <label htmlFor="mp-description" className={labelCls}>Description (optional)</label>
                  <textarea id="mp-description" rows={3} value={draft.description} onChange={(e) => set({ description: e.target.value })} className={`${inputCls} py-2`} />
                </div>
              </>
            )}
          </div>

          <div className="space-y-3 border-t border-slate-200 px-5 py-3">
            {warnings.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="flex items-center gap-1.5 font-semibold"><AlertIcon className="h-4 w-4" /> Please check before saving</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
              </div>
            )}
            {error && <p role="alert" className="text-xs font-semibold text-rose-700">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="min-h-[44px] rounded-xl bg-brand-500 px-5 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-60 cursor-pointer">
                {saving ? "Saving…" : product ? "Save changes" : "Add product"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

// What a category fixes by itself. Brand, type and price are never guessed: a guess left in place becomes a wrong entry.
function startOf(category) {
  const spec = getCategorySpec(category.name);
  return {
    categoryId: category.id,
    subCategoryName: "",
    type: "",
    grade: "",
    unit: spec.defaultUnit || "",
    customPacks: spec.availablePackSizes ? { availablePackSizes: [...spec.availablePackSizes] } : spec.sizePricing ? { sizeRates: emptyRatesFor(spec) } : null,
  };
}
