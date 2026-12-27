import { useState } from "react";
import { useAdmin } from "../../context/AdminContext";
import { useAlert } from "../../context/AlertContext";
import useSaveAction from "../../utils/useSaveAction";
import MartSettings from "./MartSettings";
import { CloseIcon, PlusIcon } from "../../components/ui/Icons";

/** Admin: categories and their sub-categories */
export default function CategoriesTab() {
  const {
    categories = [], subCategories = [], masterProducts = [], products = [],
    addCategory, updateCategory, removeCategory, toggleCategoryActive, addSubCategory, removeSubCategory, backfillSubCategories,
  } = useAdmin();
  const { showAlert, showConfirm } = useAlert();
  const { busy, run } = useSaveAction();
  const [name, setName] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [subNames, setSubNames] = useState({});
  const [editing, setEditing] = useState(null);

  const addSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !(await run("add", () => addCategory({ name: name.trim() })))) return;
    setName("");
    setShowForm(false);
    showAlert({ title: "Category added", message: `"${name.trim()}" is saved.`, type: "success" });
  };

  const editSubmit = async (e) => {
    e.preventDefault();
    if (!(await run("edit", () => updateCategory(editing.id, editing)))) return;
    setEditing(null);
    showAlert({ title: "Category updated", message: "Changes saved.", type: "success" });
  };

  const askDelete = (c) => showConfirm({
    title: "Delete category?",
    message: `"${c.name}" can be deleted only if no product uses it.`,
    confirmText: "Delete",
    onConfirm: () => run(`delete ${c.id}`, () => removeCategory(c), "Not deleted"),
  });

  const addSub = async (c) => {
    const typed = (subNames[c.id] || "").trim();
    if (typed && (await run(`sub ${c.id}`, () => addSubCategory({ categoryId: c.id, name: typed })))) setSubNames((prev) => ({ ...prev, [c.id]: "" }));
  };

  const askRemoveSub = (sub, c) => showConfirm({
    title: "Remove sub-category?",
    message: `"${sub.name}" will be removed from ${c.name}.`,
    confirmText: "Remove",
    onConfirm: () => run(sub.id, () => removeSubCategory(sub.id), "Not removed"),
  });

  const backfill = () => run("backfill", async () => {
    const done = await backfillSubCategories();
    showAlert({
      title: "Subcategories Synced",
      message: `Created ${done.createdSubCategories || 0} subcategories, tagged ${done.backfilledMasters || 0} master products & ${done.syncedListings || 0} vendor listings.`,
      type: "success",
    });
  });

  return (
    <>
      <div className="space-y-4">
        <MartSettings />
        <div data-testid="categories-header" className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div>
            <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950">Categories</h2>
            <p className="text-xs text-slate-500">Categories &amp; subcategories shown on the storefront and catalog.</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={busy === "backfill"}
              onClick={backfill}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white border border-slate-200 px-3.5 text-xs font-semibold text-navy-900 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
            >
              {busy === "backfill" ? "Syncing..." : "Auto-Assign Subcategories"}
            </button>
            <button onClick={() => setShowForm((v) => !v)} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700 active:scale-[0.98] cursor-pointer">
              <PlusIcon className="h-4 w-4" /> Add category
            </button>
          </div>
        </div>

        {showForm && (
          <form onSubmit={addSubmit} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-wrap gap-3">
            <input
              type="text"
              required
              placeholder="Category Name (e.g. Tiles & Flooring)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2 min-w-0 flex-1"
            />
            <button type="submit" disabled={busy === "add"} className="bg-brand-500 text-white text-xs font-semibold px-4 py-2 rounded-xl cursor-pointer disabled:opacity-50">{busy === "add" ? "Saving…" : "Save"}</button>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {Array.from(new Map(categories.map((c) => [c.name.toLowerCase().trim(), c])).values()).map((c) => {
            const isActive = c.isActive !== false;
            const realCount = masterProducts.filter(
              (m) =>
                m.categoryId === c.id ||
                (m.categoryName && m.categoryName.toLowerCase().trim() === c.name.toLowerCase().trim())
            ).length + products.filter(
              (p) =>
                p.categoryId === c.id ||
                (p.categoryName && p.categoryName.toLowerCase().trim() === c.name.toLowerCase().trim())
            ).length;

            const catSubs = subCategories.filter(
              (sc) => sc.categoryId === c.id || (sc.categoryName || "").toLowerCase().trim() === c.name.toLowerCase().trim()
            );
            const subInputVal = subNames[c.id] || "";

            return (
              <div key={c.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between space-y-3">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-navy-900 text-sm">{c.name}</h3>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${isActive ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-rose-50 text-rose-600 border border-rose-200"}`}>
                          {isActive ? "Active" : "Inactive"}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">{realCount} products listed</p>
                    </div>
                  </div>

                  {/* Subcategories chips + quick add */}
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      Subcategories ({catSubs.length})
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {catSubs.map((sc) => (
                        <span
                          key={sc.id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-navy-900 text-[11px] font-medium"
                        >
                          <span>{sc.name}</span>
                          {!String(sc.id).startsWith("sub-") && (
                            <button
                              type="button"
                              title="Remove subcategory"
                              disabled={busy === sc.id}
                              aria-label={`Remove ${sc.name}`}
                              onClick={() => askRemoveSub(sc, c)}
                              className="text-slate-400 hover:text-rose-600 ml-0.5 cursor-pointer"
                            >
                              ×
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        placeholder="Add subcategory (e.g. Interior)"
                        value={subInputVal}
                        onChange={(e) => setSubNames((prev) => ({ ...prev, [c.id]: e.target.value }))}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSub(c); } }}
                        className="flex-1 bg-slate-50 text-[11px] border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none focus:border-brand-500"
                      />
                      <button
                        type="button"
                        disabled={busy === `sub ${c.id}`}
                        onClick={() => addSub(c)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-navy-950 text-[11px] font-semibold cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100">
                  <button
                    disabled={busy === c.id}
                    onClick={() => run(c.id, () => toggleCategoryActive(c))}
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${isActive ? "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100" : "bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50 cursor-pointer"}`}
                  >
                    {isActive ? "Deactivate" : "Activate"}
                  </button>
                  <button
                    onClick={() => setEditing({ ...c })}
                    className="text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg px-2.5 py-1 cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    disabled={busy === `delete ${c.id}`}
                    onClick={() => askDelete(c)}
                    className="text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg px-2.5 py-1 cursor-pointer disabled:opacity-50 flex items-center gap-1"
                  >
                    {busy === `delete ${c.id}` ? (
                      <>
                        <span className="w-3 h-3 border-2 border-rose-600 border-t-transparent rounded-full animate-spin" />
                        <span>Deleting...</span>
                      </>
                    ) : (
                      "Delete"
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {editing && (
        <div className="bc-fade-in fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bc-pop-in bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-semibold text-navy-900 text-base">Edit Category</h3>
              <button onClick={() => setEditing(null)} className="text-slate-400 hover:text-navy-900 text-lg leading-none"><CloseIcon className="h-4 w-4" /></button>
            </div>
            <form onSubmit={editSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">Category Name *</label>
                <input
                  type="text"
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-semibold"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">Cancel</button>
                <button type="submit" disabled={busy === "edit"} className="px-5 py-2 text-xs font-semibold text-white bg-brand-500 rounded-xl hover:bg-brand-600 shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer">
                  {busy === "edit" ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    "Save Category"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
