import { useEffect, useState } from "react";
import { useAdmin } from "../../context/AdminContext";
import { useAlert } from "../../context/AlertContext";
import useSaveAction from "../../utils/useSaveAction";
import { districtFee } from "../../utils/orderTotals";
import { CloseIcon, PlusIcon } from "../../components/ui/Icons";

const EMPTY_FORM = { name: "", state: "Uttar Pradesh", baseDeliveryCharge: 49 };

/** Admin: the districts we deliver to, their delivery fee, and the free delivery rule */
export default function RegionsTab() {
  const { regions = [], addRegion, updateRegion, removeRegion, toggleRegionActive, walletSettings, updateWalletSettings } = useAdmin();
  const { showAlert, showConfirm } = useAlert();
  const { busy, run } = useSaveAction();
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const { freeDeliveryEnabled, freeDeliveryMinAmount } = walletSettings;
  const [free, setFree] = useState({ freeDeliveryEnabled: true, freeDeliveryMinAmount: 2000 });

  useEffect(() => {
    setFree({ freeDeliveryEnabled: freeDeliveryEnabled !== false, freeDeliveryMinAmount: Number(freeDeliveryMinAmount ?? 2000) });
  }, [freeDeliveryEnabled, freeDeliveryMinAmount]);

  const saveFree = async () => {
    if (!(await run("free", () => updateWalletSettings(free)))) return;
    const amount = Number(free.freeDeliveryMinAmount);
    showAlert({
      title: "Free delivery saved",
      message: !free.freeDeliveryEnabled ? "Every order pays the district fee." : amount > 0 ? `Orders of ₹${amount.toLocaleString("en-IN")} or more are delivered free.` : "Every order is delivered free.",
      type: "success",
    });
  };

  const addSubmit = async (e) => {
    e.preventDefault();
    if (!(await run("add", () => addRegion({ ...form, name: form.name.trim() })))) return;
    setForm(EMPTY_FORM);
    setShowForm(false);
    showAlert({ title: "Region added", message: `${form.name.trim()} is saved.`, type: "success" });
  };

  const editSubmit = async (e) => {
    e.preventDefault();
    if (!(await run("edit", () => updateRegion(editing.id, editing)))) return;
    setEditing(null);
    showAlert({ title: "Region updated", message: "Changes saved.", type: "success" });
  };

  const askDelete = (r) => showConfirm({
    title: "Delete region?",
    message: `${r.name} can be deleted only if no vendor, District Representative or customer address uses it.`,
    confirmText: "Delete",
    onConfirm: () => run(`delete ${r.id}`, () => removeRegion(r), "Not deleted"),
  });

  return (
    <>
      <div className="space-y-4">
        {/* Free Delivery Control Hub */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950">Free delivery</h2>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${free.freeDeliveryEnabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                  {free.freeDeliveryEnabled ? "On" : "Off"}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Orders above this amount are delivered free. When off, the district fee always applies.
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 cursor-pointer bg-white border border-slate-200 px-3 py-2 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors select-none">
                <input
                  type="checkbox"
                  checked={Boolean(free.freeDeliveryEnabled)}
                  onChange={(e) => setFree((prev) => ({ ...prev, freeDeliveryEnabled: e.target.checked }))}
                  className="w-4 h-4 rounded accent-brand-600 cursor-pointer"
                />
                <span className="text-xs font-semibold text-navy-900">Free delivery on</span>
              </label>

              <div className="flex items-center gap-1.5 bg-white border border-slate-200 px-3 py-1.5 rounded-xl shadow-2xs">
                <span className="text-xs font-semibold text-slate-500">Above ₹</span>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={free.freeDeliveryMinAmount ?? ""}
                  onChange={(e) => setFree((prev) => ({ ...prev, freeDeliveryMinAmount: e.target.value }))}
                  className="w-24 text-xs font-semibold text-navy-900 outline-none"
                  placeholder="2000"
                />
              </div>

              <button
                type="button"
                onClick={saveFree}
                disabled={busy === "free"}
                className="bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold h-10 px-4 rounded-xl cursor-pointer active:scale-[0.98] disabled:opacity-50 flex items-center gap-1.5 transition-all"
              >
                {busy === "free" ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>Save Delivery Rule</span>
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div>
            <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950">Regions & delivery fees</h2>
            <p className="text-xs text-slate-500">Districts BuildCity delivers to, with their delivery fee.</p>
          </div>
          <button onClick={() => setShowForm((v) => !v)} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700 active:scale-[0.98] cursor-pointer">
            <PlusIcon className="h-4 w-4" /> Add region
          </button>
        </div>

        {showForm && (
          <form onSubmit={addSubmit} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-wrap gap-3">
            <input
              type="text"
              required
              placeholder="District Name (e.g. Gazipur)"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2 w-full sm:w-auto sm:min-w-0 sm:flex-1"
            />
            <input
              type="number"
              required
              min="0"
              placeholder="Delivery Charge (₹)"
              value={form.baseDeliveryCharge}
              onChange={(e) => setForm({ ...form, baseDeliveryCharge: e.target.value })}
              className="bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2 min-w-0 flex-1 sm:w-36 sm:flex-none"
            />
            <button type="submit" disabled={busy === "add"} className="bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold px-4 py-2 rounded-xl disabled:opacity-50 flex items-center gap-1.5 cursor-pointer">
              {busy === "add" ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                "Save"
              )}
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from(new Map(regions.map((r) => [r.name.toLowerCase().trim(), r])).values()).map((r) => {
            const isActive = r.isActive !== false;
            return (
              <div key={r.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-navy-900 text-sm flex items-center gap-1">{r.name}</h3>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${isActive ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-rose-50 text-rose-600 border border-rose-200"}`}>
                      {isActive ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{r.state || "Uttar Pradesh"}</p>
                  <p className="text-xs font-semibold text-brand-600 mt-1">Delivery Charge: ₹{districtFee(r)}</p>
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100">
                  <button
                    disabled={busy === r.id}
                    onClick={() => run(r.id, () => toggleRegionActive(r))}
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${isActive ? "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100" : "bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50 cursor-pointer"}`}
                  >
                    {isActive ? "Deactivate" : "Activate"}
                  </button>
                  <button
                    onClick={() => setEditing({ ...r })}
                    className="text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg px-2.5 py-1 cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    disabled={busy === `delete ${r.id}`}
                    onClick={() => askDelete(r)}
                    className="text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg px-2.5 py-1 cursor-pointer disabled:opacity-50 flex items-center gap-1"
                  >
                    {busy === `delete ${r.id}` ? (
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
              <h3 className="font-semibold text-navy-900 text-base">Edit District Region</h3>
              <button onClick={() => setEditing(null)} className="text-slate-400 hover:text-navy-900 text-lg leading-none"><CloseIcon className="h-4 w-4" /></button>
            </div>
            <form onSubmit={editSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">District Name *</label>
                <input
                  type="text"
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">Base Delivery Charge (₹) *</label>
                <input
                  type="number"
                  required
                  min="0"
                  value={editing.baseDeliveryCharge}
                  onChange={(e) => setEditing({ ...editing, baseDeliveryCharge: e.target.value })}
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
                    "Save District Region"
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
