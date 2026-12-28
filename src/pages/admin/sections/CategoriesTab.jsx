import { useState } from "react";
import { RowButton } from "../../../components/staff/StaffRow";
import FormSheet from "../../../components/ui/FormSheet";
import { AlertIcon, CloseIcon, LayersIcon } from "../../../components/ui/Icons";
import useCheckedForm from "../../../components/ui/useCheckedForm";
import { useAdmin } from "../../../context/AdminContext";
import { useAlert } from "../../../context/AlertContext";
import { countLabel } from "../../../utils/priceDisplay";
import useSaveAction from "../../../utils/useSaveAction";
import { PlusIcon } from "../../vendor/ui/icons";
import { Button, Card, EmptyState, Field, PageHeader, Spinner } from "../../vendor/ui/primitives";
import MartSwitches from "./MartSwitches";

const lower = (text) => String(text || "").trim().toLowerCase();
// Suggested sub-categories that nobody has saved yet have made-up ids (AdminContext)
const isSaved = (sub) => !String(sub.id).startsWith("sub-");

function NameForm({ id, send, start, label, placeholder }) {
  const form = useCheckedForm({ name: start }, ({ name }) => ({ name: name.trim() ? "" : "Enter a name." }));
  const submit = (e) => {
    e.preventDefault();
    const good = form.check();
    if (good) send(good.name.trim());
  };
  return (
    <form id={id} ref={form.formRef} onSubmit={submit} noValidate>
      <Field label={label} {...form.field("name")} maxLength={60} autoComplete="off" autoCapitalize="words" placeholder={placeholder} autoFocus />
    </form>
  );
}

function CategoryRow({ category, subs, about, busy, onEdit, onAddSub, onRemoveSub, onToggle, onDelete }) {
  const isShown = category.isActive !== false;
  return (
    <li data-testid="category-row" className="px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-[1_1_14rem]">
          <h2 className="break-words text-[15px] font-semibold leading-snug text-navy-950">{category.name}</h2>
          <p className="mt-0.5 text-[13px] text-slate-600">{isShown ? "" : "Hidden from customers. "}{about}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <RowButton onClick={onEdit} aria-label={`Rename ${category.name}`}>Rename</RowButton>
          <RowButton tone={isShown ? "quiet" : "good"} disabled={busy !== null} working={busy === `toggle ${category.id}`} onClick={onToggle} aria-label={`${isShown ? "Hide" : "Show"} ${category.name}`}>{isShown ? "Hide" : "Show"}</RowButton>
          <RowButton tone="delete" disabled={busy !== null} working={busy === `delete ${category.id}`} onClick={onDelete} aria-label={`Delete ${category.name}`}>Delete</RowButton>
        </div>
      </div>
      <ul aria-label={`Sub-categories of ${category.name}`} className="mt-3 flex flex-wrap gap-2">
        {subs.map((sub) => (
          <li key={sub.id} className="flex min-h-10 items-center rounded-lg bg-cement-100 pl-3 text-sm font-medium text-navy-950">
            <span className={isSaved(sub) ? "" : "pr-3"}>{sub.name}</span>
            {isSaved(sub) && (
              <button type="button" disabled={busy !== null} onClick={() => onRemoveSub(sub)} aria-label={`Remove ${sub.name}`} className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:text-rose-700">
                {busy === sub.id ? <Spinner className="h-3.5 w-3.5" /> : <CloseIcon className="h-3.5 w-3.5" />}
              </button>
            )}
          </li>
        ))}
        <li>
          <button type="button" onClick={onAddSub} aria-label={`Add a sub-category to ${category.name}`} className="flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-brand-700 ring-1 ring-inset ring-cement-200 transition-colors hover:bg-cement-50">
            <PlusIcon className="h-4 w-4" strokeWidth={2.25} />Add sub-category
          </button>
        </li>
      </ul>
    </li>
  );
}

/** How the shop is divided: categories, their sub-categories, and the marts. say(text) shows what was done. */
export default function CategoriesTab({ say }) {
  const {
    categories, subCategories, masterProducts, products,
    addCategory, updateCategory, toggleCategoryActive, removeCategory, addSubCategory, removeSubCategory, backfillSubCategories,
  } = useAdmin();
  const { showConfirm } = useAlert();
  const { busy, run } = useSaveAction();
  const [form, setForm] = useState(null); // { category: {} for a new one } or { subOf: a category }

  const isIn = (category) => (x) => x.categoryId === category.id || lower(x.categoryName) === lower(category.name);
  const unfiled = masterProducts.filter((p) => !p.subCategoryName).length;

  const aboutOf = (category) => {
    const inCatalogue = masterProducts.filter(isIn(category)).length;
    return inCatalogue > 0 ? `${countLabel(inCatalogue, "catalogue product")}, ${countLabel(products.filter(isIn(category)).length, "shop listing")}` : "No products in it yet.";
  };

  const saveCategory = async (name) => {
    const { category } = form;
    if (category.id) await updateCategory(category.id, { name });
    else await addCategory({ name });
    say(category.id ? "Saved." : `${name} is added. Shops can list products in it now.`);
    setForm(null);
  };
  const saveSub = async (name) => {
    await addSubCategory({ categoryId: form.subOf.id, name });
    say(`${name} is added to ${form.subOf.name}.`);
    setForm(null);
  };
  const toggle = async (category) => {
    const isShown = category.isActive !== false;
    if (await run(`toggle ${category.id}`, () => toggleCategoryActive(category))) say(isShown ? `${category.name} is hidden from customers.` : `Customers see ${category.name} again.`);
  };
  const remove = (category) =>
    showConfirm({
      title: `Delete ${category.name}?`,
      message: "This works only while no product is in it. To take it out of the shop, hide it instead.",
      type: "error",
      confirmText: "Delete",
      cancelText: "Keep",
      onConfirm: async () => {
        if (await run(`delete ${category.id}`, () => removeCategory(category), "Not deleted")) say(`${category.name} is deleted.`);
      },
    });
  const removeSub = (sub, category) =>
    showConfirm({
      title: `Remove ${sub.name}?`,
      message: `It goes away from ${category.name}.`,
      type: "warning",
      confirmText: "Remove",
      cancelText: "Keep",
      onConfirm: async () => {
        if (await run(sub.id, () => removeSubCategory(sub.id), "Not removed")) say(`${sub.name} is removed.`);
      },
    });
  const fileProducts = () =>
    run("file", async () => {
      const { backfilledMasters: filed } = await backfillSubCategories();
      say(filed > 0 ? `${countLabel(filed, "product")} filed by ${filed === 1 ? "its name" : "their names"}.` : "No name says clearly where it belongs. Choose the sub-category in the product itself.");
    });
  const addButton = <Button size="sm" onClick={() => setForm({ category: {} })}><PlusIcon className="h-4 w-4" strokeWidth={2.25} />Add category</Button>;

  return (
    <div className="space-y-4">
      <PageHeader title="Categories" subtitle="How the shop is divided. Customers browse and filter by them." actions={categories.length > 0 && addButton} />
      <MartSwitches say={say} />
      {unfiled > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 px-4 py-3.5 text-sm leading-snug text-amber-950 ring-1 ring-inset ring-amber-600/20 sm:px-5">
          <p className="flex min-w-0 flex-[1_1_16rem] items-start gap-2.5"><AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />{countLabel(unfiled, "product")} without a sub-category. Customers can&apos;t find {unfiled === 1 ? "it" : "them"} with the filters.</p>
          <Button variant="secondary" size="sm" disabled={busy !== null} onClick={fileProducts}>{busy === "file" && <Spinner />}Fill in by name</Button>
        </div>
      )}
      <Card className="overflow-hidden">
        {categories.length === 0 ? (
          <EmptyState icon={LayersIcon} title="No categories yet" description="Products need a category before shops can list them." action={addButton} />
        ) : (
          <ul className="divide-y divide-slate-100">
            {categories.map((category) => (
              <CategoryRow
                key={category.id} category={category} busy={busy} subs={subCategories.filter(isIn(category))}
                about={aboutOf(category)}
                onEdit={() => setForm({ category })} onAddSub={() => setForm({ subOf: category })} onRemoveSub={(sub) => removeSub(sub, category)} onToggle={() => toggle(category)} onDelete={() => remove(category)}
              />
            ))}
          </ul>
        )}
      </Card>
      {form?.category && (
        <FormSheet title={form.category.id ? `Rename ${form.category.name}` : "Add a category"} action={form.category.id ? "Save" : "Add category"} note={form.category.id ? "Every listing in it gets the new name." : undefined} fullHeightMobile={false} onSend={saveCategory} onClose={() => setForm(null)}>
          {(wired) => <NameForm {...wired} start={form.category.name || ""} label="Name" placeholder="e.g. Tiles and flooring" />}
        </FormSheet>
      )}
      {form?.subOf && (
        <FormSheet title={`Add to ${form.subOf.name}`} action="Add sub-category" fullHeightMobile={false} onSend={saveSub} onClose={() => setForm(null)}>
          {(wired) => <NameForm {...wired} start="" label="Sub-category" placeholder="e.g. Interior" />}
        </FormSheet>
      )}
    </div>
  );
}
