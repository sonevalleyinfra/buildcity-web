import { useRef, useState } from "react";
import DescriptionDraft from "./DescriptionDraft";
import ExtraProductFields, { calcTileBoxCoverage } from "./ExtraProductFields";
import TmtSizeEditor from "../../../components/tmt/TmtSizeEditor";
import { emptyRatesFor } from "../../../components/tmt/tmtDraft";
import Choices from "../../../components/ui/Choices";
import FormSheet from "../../../components/ui/FormSheet";
import { AlertIcon, CloseIcon, ImageIcon, PlusIcon } from "../../../components/ui/Icons";
import { useAdmin } from "../../../context/AdminContext";
import { DEFAULT_SUBCATEGORIES } from "../../../data/subcategoriesData";
import { getCategorySpec } from "../../../utils/categoryAttributes";
import { cementDetails, checkMasterDraft, masterDraft, productIssues, tidy } from "../../../utils/masterCatalog";
import { readSizeRates, sizeText, unitWord } from "../../../utils/steelPricing";
import { Button, Field, Switch } from "../../vendor/ui/primitives";
import { resolveProductImage } from "../../vendor/utils/productImage";

const READY_PICTURES = [
  { label: "Cement", url: "/categories/cement.webp" },
  { label: "Paint", url: "/categories/paints.webp" },
  { label: "Steel", url: "/categories/steel.webp" },
  { label: "Gitti", url: "/categories/crushed_stone.webp" },
  { label: "Plumbing", url: "/categories/plumbing.webp" },
  { label: "Tiles", url: "/categories/tiles.webp" },
];
const MAX_PICTURES = 6;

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

function Suggestions({ options, value, onPick }) {
  if (options.length === 0) return null;
  return (
    <div role="group" aria-label="Suggestions" className="mt-2 flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button
          key={option} type="button" aria-pressed={value === option} onClick={() => onPick(option)}
          className={`min-h-9 cursor-pointer rounded-lg px-3 text-[13px] font-medium transition-colors ${value === option ? "bg-navy-950 text-white" : "bg-cement-100 text-slate-700 hover:bg-cement-200"}`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

/** A text box with suggestions to tap; typing something else is allowed */
function SuggestedField({ suggestions = [], value, onChange, className, ...field }) {
  return (
    <div className={className}>
      <Field autoComplete="off" {...field} value={value} onChange={(e) => onChange(e.target.value)} />
      <Suggestions options={suggestions} value={value} onPick={onChange} />
    </div>
  );
}

function Thumb({ url }) {
  const [broken, setBroken] = useState("");
  if (!url || broken === url) return <ImageIcon className="h-5 w-5 text-slate-400" />;
  return <img src={resolveProductImage(url)} alt="" className="-ml-1.5 h-9 w-9 rounded-lg object-cover" onError={() => setBroken(url)} />;
}

function Pictures({ images, problem, onChange }) {
  const rows = images.length > 0 ? images : [""];
  const set = (i, url) => onChange(rows.map((v, j) => (j === i ? url : v)));
  return (
    <div className="space-y-3">
      {rows.map((url, i) => (
        <Field
          key={i} name={`picture${i}`} label={i === 0 ? "Main picture" : `Picture ${i + 1}`} prefix={<Thumb url={url.trim()} />} value={url} onChange={(e) => set(i, e.target.value)}
          type="text" inputMode="url" autoComplete="off" placeholder="https://" error={problem.field === `picture${i}` ? problem.text : undefined}
          action={(url || rows.length > 1) && (
            <button type="button" aria-label={`Remove picture ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))} className="flex min-h-12 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700">
              <CloseIcon className="h-4 w-4" />
            </button>
          )}
        />
      ))}
      {!rows[0].trim() ? (
        <div>
          <p className="text-[13px] text-slate-600">No photo of it yet? Start with a drawing of the material:</p>
          <Suggestions options={READY_PICTURES.map((p) => p.label)} onPick={(label) => set(0, READY_PICTURES.find((p) => p.label === label).url)} />
        </div>
      ) : (
        rows.length < MAX_PICTURES && rows.every((r) => r.trim()) && <Button variant="secondary" size="sm" onClick={() => onChange([...rows, ""])}><PlusIcon className="h-4 w-4" />Add another picture</Button>
      )}
    </div>
  );
}

function Form({ id, send, say, product, startCategory }) {
  const { categories, subCategories, masterProducts, products, assistantOpen } = useAdmin();
  const formRef = useRef(null);
  const [draft, setDraft] = useState(() => {
    const start = masterDraft(product);
    const category = !product && categories.find((c) => c.name === startCategory);
    return category ? { ...start, ...startOf(category) } : start;
  });
  const [problem, setProblem] = useState({}); // { field, text } of what stopped the last try
  const set = (patch) => {
    setDraft((d) => ({ ...d, ...patch }));
    setProblem({});
    say("");
  };
  const wired = (field, key = field) => ({ name: field, value: draft[key], onChange: (value) => set({ [key]: value }), error: problem.field === field ? problem.text : undefined });

  const category = categories.find((c) => c.id === draft.categoryId) || null;
  const baseSpec = getCategorySpec(category?.name || "", draft.subCategoryName);
  const useKgMode = Boolean(
    baseSpec.kgMode &&
      !(draft.customPacks?.availablePackSizes?.length) &&
      String(draft.unit || "").toLowerCase().includes("kg")
  );
  const spec = useKgMode ? { ...baseSpec, ...baseSpec.kgMode, availablePackSizes: null } : baseSpec;
  const isCement = spec.categoryType === "cement";
  const dbSubs = subCategories.filter(
    (s) => category && s.isActive !== false && (s.categoryId === category.id || tidy(s.categoryName).toLowerCase() === tidy(category.name).toLowerCase())
  );
  const defaultSubs = category ? (DEFAULT_SUBCATEGORIES[tidy(category.name).toLowerCase()] || []) : [];
  const subs = [
    ...dbSubs,
    ...defaultSubs
      .filter((name) => !dbSubs.some((s) => tidy(s.name).toLowerCase() === name.toLowerCase()))
      .map((name) => ({ id: `default-${name}`, name })),
  ];
  const subLabel = isCement ? "Cement type" : "Sub-category";
  const cement = isCement ? cementDetails(draft.subCategoryName) : null;
  // Type and grade are only asked when the sub-category doesn't settle them
  const asksDetails = !cement && !(isCement && subs.length > 0 && !draft.subCategoryName);
  const sizeRates = draft.customPacks?.sizeRates;
  // Once saved, a product priced by size stays that way: vendors' rates hang on it
  const savedBySize = Boolean(readSizeRates(product?.customPacks));
  const packs = draft.customPacks?.availablePackSizes || [];
  const grades = draft.customPacks?.availableGrades || [];
  const sizeOptions = spec.tileSizes || spec.pipeSizes || spec.itemSizes;
  const sizeWord = spec.tileSizes ? "tileSize" : spec.pipeSizes ? "pipeSize" : "itemSize";

  // Brands already in this category come first, most used first, so one brand keeps one spelling
  const brandUse = {};
  for (const p of masterProducts) if (p.categoryId === draft.categoryId && tidy(p.brand)) brandUse[tidy(p.brand)] = (brandUse[tidy(p.brand)] || 0) + 1;
  const usedBrands = Object.keys(brandUse).sort((a, b) => brandUse[b] - brandUse[a] || a.localeCompare(b));
  const typed = tidy(draft.brand).toLowerCase();
  const brandChoices = [...new Set([...usedBrands, ...(spec.brandPresets || [])])];
  const brands = (typed && !brandChoices.some((b) => b.toLowerCase() === typed) ? brandChoices.filter((b) => b.toLowerCase().includes(typed)) : brandChoices).slice(0, 8);

  const checked = checkMasterDraft(draft, { category, subCategories: subs, hadImage: !product || masterDraft(product).images.length > 0 });
  const warnings = checked.value ? productIssues({ ...checked.value, id: product?.id }, masterProducts) : [];

  // What the AI may know when it writes a draft of the description
  const facts = {
    name: tidy(draft.name), brand: tidy(draft.brand), category: category?.name, subCategory: draft.subCategoryName,
    type: cement?.type || draft.type, grade: cement?.grade || draft.grade, unit: sizeRates ? unitWord(sizeRates.sellBy) : draft.unit,
    sizes: sizeRates ? sizeRates.sizes.map((s) => sizeText(sizeRates.sellBy, s.mm)).filter(Boolean).join(", ") : packs.join(", "),
  };

  const chooseCategory = (categoryId) => {
    const next = categories.find((c) => c.id === categoryId);
    // The old category's sub-category, type, grade and unit don't fit the new one. Rates vendors already use stay.
    set(next ? { ...startOf(next), ...(savedBySize ? { customPacks: draft.customPacks } : {}) } : { categoryId: "" });
  };
  const submit = (e) => {
    e.preventDefault();
    if (checked.value) return send({ value: checked.value, addsSub: subs.length === 0 });
    const field = formRef.current.elements[checked.field];
    if (!field) return say(checked.error);
    setProblem({ field: checked.field, text: checked.error });
    field.focus();
  };

  return (
    <form id={id} ref={formRef} onSubmit={submit} noValidate className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Category" name="category" value={draft.categoryId} onChange={(e) => chooseCategory(e.target.value)} error={problem.field === "category" ? problem.text : undefined}>
          <option value="">Choose one</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Field>
        {category && (subs.length > 0 ? (
          <Field
            label={subLabel} {...wired("sub", "subCategoryName")}
            onChange={(e) => {
              const nextSub = e.target.value;
              const nextBase = getCategorySpec(category.name, nextSub);
              if (nextBase.kgMode && nextSub.toLowerCase().includes("putty")) {
                const { availablePackSizes: _removed, ...rest } = draft.customPacks || {};
                set({ subCategoryName: nextSub, unit: nextBase.kgMode.defaultUnit, customPacks: Object.keys(rest).length > 0 ? rest : null });
                return;
              }
              if (nextBase.kgMode && useKgMode) {
                set({ subCategoryName: nextSub, unit: nextBase.defaultUnit, customPacks: { ...(draft.customPacks || {}), availablePackSizes: [...nextBase.availablePackSizes] } });
                return;
              }
              const prevDefault = getCategorySpec(category.name, draft.subCategoryName).defaultUnit;
              const unitUpdate = !draft.unit || draft.unit === prevDefault ? { unit: nextBase.defaultUnit || draft.unit } : {};
              const { availableGrades: _oldGrades, ...restPacks } = draft.customPacks || {};
              const nextPacks = nextBase.availableGrades ? { ...restPacks, availableGrades: [] } : restPacks;
              set({ subCategoryName: nextSub, ...unitUpdate, customPacks: Object.keys(nextPacks).length > 0 ? nextPacks : null });
            }}
            hint={cement ? `Customers read: ${[...new Set([cement.type, cement.grade])].join(", ")}` : undefined}
          >
            <option value="">Choose one</option>
            {draft.subCategoryName && !subs.some((s) => s.name === draft.subCategoryName) && <option>{draft.subCategoryName}</option>}
            {subs.map((s) => <option key={s.id}>{s.name}</option>)}
          </Field>
        ) : (
          <SuggestedField label={subLabel} {...wired("sub", "subCategoryName")} hint={`${category.name} has none yet. What you type is added to it.`} />
        ))}
      </div>

      {category && (
        <>
          <div>
            <SuggestedField label="Product name" {...wired("name")} placeholder={spec.titlePlaceholder} />
            {(sizeOptions) && (
              <>
                <p className="mt-2 text-[13px] text-slate-600">Add the size to the name:</p>
                <Suggestions
                  options={sizeOptions} value={draft.customPacks?.[sizeWord]}
                  onPick={(size) => {
                    const cov = sizeWord === "tileSize" ? calcTileBoxCoverage(size, draft.customPacks?.piecesPerBox) : "";
                    set({
                      name: draft.name.includes(size) ? draft.name : tidy(`${draft.name} ${size}`),
                      customPacks: { ...draft.customPacks, [sizeWord]: size, ...(cov ? { coveragePerBox: cov } : {}) },
                    });
                  }}
                />
              </>
            )}
          </div>
          <SuggestedField label="Brand" {...wired("brand")} suggestions={brands} />

          {asksDetails && (
            <div className="grid gap-5 sm:grid-cols-2">
              <SuggestedField label={spec.typeLabel} optional {...wired("type")} suggestions={spec.typePresets} />
              <SuggestedField label={spec.gradeLabel} optional {...wired("grade")} suggestions={spec.gradePresets} />
            </div>
          )}

          <ExtraProductFields
            spec={spec}
            customPacks={draft.customPacks}
            onPatch={(patch) => set({ customPacks: { ...(draft.customPacks || {}), ...patch } })}
          />

          {baseSpec.kgMode && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-semibold text-navy-950">
                  {useKgMode ? "Pack unit (Kg)" : "Pack sizes this paint comes in"}
                </span>
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      set({
                        unit: baseSpec.defaultUnit,
                        customPacks: { ...(draft.customPacks || {}), availablePackSizes: [...baseSpec.availablePackSizes] },
                      })
                    }
                    className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition-colors ${!useKgMode ? "bg-navy-950 text-white" : "text-slate-600 hover:text-navy-950"}`}
                  >
                    Litre
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const { availablePackSizes: _removed, ...rest } = draft.customPacks || {};
                      set({
                        unit: baseSpec.kgMode.defaultUnit,
                        customPacks: Object.keys(rest).length > 0 ? rest : null,
                      });
                    }}
                    className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition-colors ${useKgMode ? "bg-navy-950 text-white" : "text-slate-600 hover:text-navy-950"}`}
                  >
                    Kg
                  </button>
                </div>
              </div>
              {spec.availablePackSizes && (
                <Choices
                  multiple compact layout="wrap" options={spec.availablePackSizes.map((pack) => ({ value: pack, label: pack }))}
                  value={packs} onChange={(availablePackSizes) => set({ customPacks: { ...draft.customPacks, availablePackSizes } })}
                />
              )}
            </div>
          )}

          {!baseSpec.kgMode && spec.availablePackSizes && (
            <Choices
              legend="Pack sizes this paint comes in" multiple compact layout="wrap" options={spec.availablePackSizes.map((pack) => ({ value: pack, label: pack }))}
              value={packs} onChange={(availablePackSizes) => set({ customPacks: { ...draft.customPacks, availablePackSizes } })}
            />
          )}

          {spec.availableGrades && (
            <Choices
              legend={spec.variantLegend || "Grades this adhesive comes in (each gets its own shop rate)"}
              multiple
              compact
              layout="wrap"
              options={spec.availableGrades.map((g) => ({ value: g, label: g }))}
              value={grades}
              onChange={(availableGrades) =>
                set({
                  grade: availableGrades.join(", "),
                  customPacks: { ...(draft.customPacks || {}), availableGrades },
                })
              }
            />
          )}

          {spec.sizePricing && !savedBySize && (
            <Switch
              label={spec.loosePricing ? "Sand or gitti, sold loose by the CFT" : "TMT bars, priced by thickness"} hint={spec.loosePricing ? "Switch off for packed goods such as bricks or blocks." : "Switch off for other steel such as binding wire or angles."}
              checked={Boolean(sizeRates)}
              onChange={(on) => {
                const { sizeRates: _removed, ...rest } = draft.customPacks || {};
                set({ customPacks: on ? { ...rest, sizeRates: emptyRatesFor(spec) } : rest });
              }}
            />
          )}
          {sizeRates ? (
            <TmtSizeEditor
              value={sizeRates} onChange={(next) => set({ customPacks: { ...draft.customPacks, sizeRates: next } })}
              sellByLocked={savedBySize && products.some((p) => p.masterProductId === product.id)}
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2">
              <SuggestedField label="Unit the price is for" {...wired("unit")} suggestions={spec.unitPresets} />
              <Field
                label="Suggested price" optional prefix="₹" {...wired("price", "suggestedPrice")} onChange={(e) => set({ suggestedPrice: e.target.value.replace(/[^\d.]/g, "") })} type="text" inputMode="decimal" autoComplete="off"
                hint={`${draft.unit ? `For one ${tidy(draft.unit)}. ` : ""}Shops set their own price.`}
              />
            </div>
          )}

          <Pictures images={draft.images} problem={problem} onChange={(images) => set({ images })} />
          <div>
            <Field label="Description" optional name="description" rows={draft.description.length > 200 ? 8 : 4} value={draft.description} onChange={(e) => set({ description: e.target.value })} hint="What it is good for, in two or three sentences. Customers read it on the product page." />
            {assistantOpen && <DescriptionDraft facts={facts} text={draft.description} onText={(description) => set({ description })} />}
          </div>

          {warnings.length > 0 && (
            <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm leading-snug text-amber-950 ring-1 ring-inset ring-amber-600/20">
              <p className="flex items-center gap-2 font-semibold"><AlertIcon className="h-4 w-4 shrink-0" />Please check before saving</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-6">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            </div>
          )}
        </>
      )}
    </form>
  );
}

/** Add a product to the catalogue shops choose from, or change one. onSaved(name) after it was saved. */
export default function MasterProductForm({ product, startCategory = "", onSaved, onClose }) {
  const { addMasterProduct, updateMasterProduct, addSubCategory } = useAdmin();
  const save = async ({ value: checked, addsSub }) => {
    const value = { ...checked };
    // A typed sub-category is saved first, so the product is linked to it
    if (addsSub && value.subCategoryName) {
      const sub = await addSubCategory({ categoryId: value.categoryId, name: value.subCategoryName });
      value.subCategoryId = sub.id;
      value.subCategoryName = sub.name;
    }
    if (product) {
      // Sizes are only sent when they changed: the server copies them onto every vendor's listing
      const { customPacks, ...edit } = value;
      const changed = JSON.stringify(customPacks) !== JSON.stringify(product.customPacks || null);
      await updateMasterProduct(product.id, changed ? { ...edit, customPacks: customPacks || {} } : edit);
    } else await addMasterProduct({ ...value, addedBy: "Admin" });
    onSaved(value.name);
  };
  return (
    <FormSheet title={product ? "Edit master product" : "New master product"} action={product ? "Save changes" : "Add product"} size="lg" onSend={save} onClose={onClose}>
      {(wired) => <Form {...wired} product={product} startCategory={startCategory} />}
    </FormSheet>
  );
}
