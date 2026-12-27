import { useState } from "react";
import { useAdmin } from "../../context/AdminContext";
import { useAlert } from "../../context/AlertContext";
import useSaveAction from "../../utils/useSaveAction";
import { indiaDay } from "../../utils/indiaDay";
import { CloseIcon, PlusIcon, TagIcon } from "../../components/ui/Icons";

const emptyForm = () => ({ code: "", title: "", discountAmount: 100, minOrder: 1000, expiryDate: indiaDay(30) });

/** Admin: discount codes for checkout */
export default function CouponsTab() {
  const { coupons = [], addCoupon, updateCoupon, toggleCouponActive, removeCoupon } = useAdmin();
  const { showAlert, showConfirm } = useAlert();
  const { busy, run } = useSaveAction();
  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);

  const addSubmit = async (e) => {
    e.preventDefault();
    const code = form.code.trim().toUpperCase();
    const saved = await run("add", () => addCoupon({ ...form, code, title: form.title.trim() }));
    if (!saved) return;
    setForm(emptyForm());
    setShowForm(false);
    showAlert({ title: "Coupon created", message: `Customers can use "${code}" now.`, type: "success" });
  };

  const editSubmit = async (e) => {
    e.preventDefault();
    const { id, code, discountAmount, minOrder, expiryDate } = editing;
    if (!(await run("edit", () => updateCoupon(id, { code, discountAmount, minOrder, expiryDate })))) return;
    setEditing(null);
    showAlert({ title: "Coupon updated", message: "Changes saved.", type: "success" });
  };

  const askDelete = (c) => showConfirm({
    title: "Delete coupon?",
    message: `Customers won't be able to use "${c.code}" any more.`,
    confirmText: "Delete",
    onConfirm: () => run(`delete ${c.id}`, () => removeCoupon(c), "Not deleted"),
  });

  return (
    <>
      <div className="space-y-4 font-sans">
        <div className="flex items-center justify-between bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div>
            <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950">Coupons</h2>
            <p className="text-xs text-slate-500">Discount codes customers can apply at checkout.</p>
          </div>
          <button onClick={() => setShowForm((v) => !v)} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700 active:scale-[0.98] cursor-pointer">
            <PlusIcon className="h-4 w-4" /> New coupon
          </button>
        </div>

        {showForm && (
          <form onSubmit={addSubmit} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
            <h4 className="font-semibold text-navy-900 text-xs">Create New Promotional Coupon</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">Coupon Code *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. SUMMER200"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-semibold uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">Discount Amount (₹) *</label>
                <input
                  type="number"
                  required
                  placeholder="200"
                  value={form.discountAmount}
                  onChange={(e) => setForm({ ...form, discountAmount: e.target.value.replace(/^0+(?=\d)/, "") })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">Minimum Order Value (₹) *</label>
                <input
                  type="number"
                  required
                  placeholder="1500"
                  value={form.minOrder}
                  onChange={(e) => setForm({ ...form, minOrder: e.target.value.replace(/^0+(?=\d)/, "") })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-semibold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">Expiry Date</label>
                <input
                  type="date"
                  min={indiaDay()}
                  value={form.expiryDate}
                  onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-semibold"
                />
                <p className="mt-1 text-[11px] text-slate-500">Leave empty for no end date.</p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">Offer Title / Heading</label>
                <input
                  type="text"
                  placeholder="e.g. Flat ₹200 OFF on Construction Materials"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-semibold"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">Cancel</button>
              <button type="submit" disabled={busy === "add"} className="px-5 py-2 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-xl shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer">
                {busy === "add" ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Saving Coupon...</span>
                  </>
                ) : (
                  "Save & Activate Coupon"
                )}
              </button>
            </div>
          </form>
        )}

        {(coupons || []).length === 0 && !showForm && (
          <div className="rounded-2xl bg-white px-6 py-12 text-center ring-1 ring-slate-200/80">
            <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <TagIcon className="h-6 w-6" />
            </span>
            <p className="text-sm font-semibold text-navy-950">No coupons yet</p>
            <p className="mt-1 text-sm text-slate-500">Create a code to offer customers a discount at checkout.</p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(coupons || []).map((cp) => {
            const todayStr = indiaDay();
            const isExpired = cp.expiryDate && cp.expiryDate < todayStr;
            const isActive = cp.isActive !== false && !isExpired;

            return (
              <div key={cp.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-4 relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-1 bg-brand-500" />
                <div>
                  <div className="flex items-center justify-between">
                    <span className="bg-brand-50 text-brand-700 font-semibold px-3 py-1 rounded-xl text-xs border border-brand-200 flex items-center gap-1 tracking-wider">
                      {cp.code}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${isActive ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-rose-50 text-rose-600 border border-rose-200"}`}>
                      {isExpired ? "Expired" : isActive ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <h3 className="font-semibold text-navy-900 text-sm mt-3">{cp.title || `Flat ₹${cp.discountAmount} OFF`}</h3>
                  <p className="text-xs font-semibold text-emerald-600 mt-1">Discount: ₹{cp.discountAmount} OFF</p>
                  <p className="text-xs text-slate-500 mt-0.5">{Number(cp.minOrder) > 0 ? `Min Order: ₹${Number(cp.minOrder).toLocaleString("en-IN")}` : "No minimum order"}</p>
                  <p className="text-[11px] text-slate-400 mt-1">Expires On: {cp.expiryDate || "Never"}</p>
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-slate-100">
                  <button
                    disabled={busy === cp.id}
                    onClick={() => run(cp.id, () => toggleCouponActive(cp))}
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${cp.isActive !== false ? "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100" : "bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50 cursor-pointer"}`}
                  >
                    {cp.isActive !== false ? "Deactivate" : "Activate"}
                  </button>
                  <button
                    onClick={() => setEditing({ ...cp, expiryDate: cp.expiryDate || "" })}
                    className="text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg px-2.5 py-1 cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    disabled={busy === `delete ${cp.id}`}
                    onClick={() => askDelete(cp)}
                    className="text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg px-2.5 py-1 cursor-pointer disabled:opacity-50 flex items-center gap-1"
                  >
                    {busy === `delete ${cp.id}` ? (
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
          <div className="bc-pop-in bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-semibold text-navy-900 text-base">Edit Coupon Details</h3>
              <button onClick={() => setEditing(null)} className="text-slate-400 hover:text-navy-900 text-lg leading-none"><CloseIcon className="h-4 w-4" /></button>
            </div>
            <form onSubmit={editSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">Coupon Code *</label>
                <input
                  type="text"
                  required
                  value={editing.code}
                  onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase() })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-semibold uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">Discount Amount (₹) *</label>
                <input
                  type="number"
                  required
                  value={editing.discountAmount}
                  onChange={(e) => setEditing({ ...editing, discountAmount: e.target.value.replace(/^0+(?=\d)/, "") })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">Minimum Order Value (₹) *</label>
                <input
                  type="number"
                  required
                  value={editing.minOrder}
                  onChange={(e) => setEditing({ ...editing, minOrder: e.target.value.replace(/^0+(?=\d)/, "") })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">Expiry Date</label>
                <input
                  type="date"
                  min={indiaDay()}
                  value={editing.expiryDate}
                  onChange={(e) => setEditing({ ...editing, expiryDate: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-semibold"
                />
                <p className="mt-1 text-[11px] text-slate-500">Leave empty for no end date.</p>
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
                    "Save Coupon"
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
