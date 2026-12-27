import { useMemo, useState } from "react";
import { useAdmin } from "../../context/AdminContext";
import { useAlert } from "../../context/AlertContext";
import useSaveAction from "../../utils/useSaveAction";
import { CloseIcon, ImageIcon } from "../../components/ui/Icons";

const EMPTY_FORM = { tag: "", title: "", imageUrl: "", targetUrl: "/categories", isActive: true, displayOrder: 1 };

/** Admin: the home page banners and their order */
export default function BannersTab() {
  const { banners = [], addBanner, updateBanner, removeBanner, toggleBannerActive, setBannerPosition } = useAdmin();
  const { showAlert, showConfirm } = useAlert();
  const { busy, run } = useSaveAction();
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const sortedBanners = useMemo(() => [...banners].sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0)), [banners]);

  const addSubmit = async (e) => {
    e.preventDefault();
    if (!(await run("add", () => addBanner(form)))) return;
    setForm(EMPTY_FORM);
    setShowForm(false);
    showAlert({ title: "Banner added", message: "The new banner is saved.", type: "success" });
  };

  const editSubmit = async (e) => {
    e.preventDefault();
    if (!(await run("edit", () => updateBanner(editing.id, editing)))) return;
    setEditing(null);
    showAlert({ title: "Banner updated", message: "Changes saved.", type: "success" });
  };

  const move = (b, position) => run("move", () => setBannerPosition(b.id, position));

  const askDelete = (b) => showConfirm({
    title: "Delete banner?",
    message: "It will no longer show on the home page.",
    confirmText: "Delete",
    onConfirm: () => run(`delete ${b.id}`, () => removeBanner(b.id), "Not deleted"),
  });

  return (
    <>
      <div className="space-y-4 font-sans">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div>
            <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950 flex items-center gap-2">
              <span>Home banners</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Manage homepage hero carousel graphics, promotional banners, and redirect links live without rebuilding the app.
            </p>
          </div>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="bg-brand-600 hover:bg-brand-700 active:scale-[0.98] text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5 self-start sm:self-auto"
          >
            <span>{showForm ? "Close Form" : "Add banner"}</span>
          </button>
        </div>

        {/* ADD BANNER FORM */}
        {showForm && (
          <form onSubmit={addSubmit} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 animate-in fade-in duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="font-semibold text-navy-900 text-xs">Create New Homepage Banner</h4>
              <span className="text-[11px] text-slate-400 font-medium">Recommended: 5:2 landscape banner (e.g. 1200×480 or 1000×400)</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-navy-900 mb-1">Banner Image URL *</label>
                  <input
                    type="url"
                    required
                    placeholder="https://res.cloudinary.com/..."
                    value={form.imageUrl}
                    onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                    className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-medium focus:border-brand-500"
                  />
                  {/* Quick Preset Buttons */}
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <span className="text-[11px] text-slate-400 font-semibold self-center">Presets:</span>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, imageUrl: "https://res.cloudinary.com/lbwxvqmg/image/upload/v1788936739/buildcitybanner.jpg", tag: "BUILD YOUR DREAM SPACE", title: "Quality Products. Best Prices." })}
                      className="text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded-md cursor-pointer"
                    >
                      Banner 1 (Cloudinary)
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, imageUrl: "https://res.cloudinary.com/lbwxvqmg/image/upload/v1788938503/banner3.png", tag: "DIRECT SITE DELIVERY", title: "Wholesale Rates. Zero Middlemen." })}
                      className="text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded-md cursor-pointer"
                    >
                      Banner 2 (Site Delivery)
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, imageUrl: "https://res.cloudinary.com/pvzxcmsk/image/upload/v1791021553/banner_6.png.png", tag: "100% CERTIFIED MATERIALS", title: "Lab Tested. Site Delivered." })}
                      className="text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded-md cursor-pointer"
                    >
                      Banner 3 (Architectural)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-navy-900 mb-1">Banner Tag / Small Header</label>
                    <input
                      type="text"
                      placeholder="e.g. DIWALI MEGA SALE"
                      value={form.tag}
                      onChange={(e) => setForm({ ...form, tag: e.target.value.toUpperCase() })}
                      className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-semibold uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-navy-900 mb-1">Main Heading / Title</label>
                    <input
                      type="text"
                      placeholder="e.g. Up to 25% OFF on Paints & Cement"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-semibold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-navy-900 mb-1">Click Redirect Link (Target URL)</label>
                  <input
                    type="text"
                    placeholder="e.g. /categories, /categories?cat=Cement, /search?q=Steel"
                    value={form.targetUrl}
                    onChange={(e) => setForm({ ...form, targetUrl: e.target.value })}
                    className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-medium"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    <span className="text-[11px] text-slate-400 font-semibold self-center">Shortcuts:</span>
                    {["/services/construction", "/categories", "/categories?cat=Cement", "/categories?cat=Paints", "/categories?cat=Steel", "/categories?cat=Plumbing"].map((path) => (
                      <button
                        key={path}
                        type="button"
                        onClick={() => setForm({ ...form, targetUrl: path })}
                        className="text-[11px] font-semibold bg-slate-100 hover:bg-brand-50 hover:text-brand-600 text-slate-600 px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                      >
                        {path}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Slider Position (Slide Number) & Active Selector */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-semibold text-navy-900 mb-1">
                      Slider Position (Slide Number) *
                    </label>
                    <select
                      value={form.displayOrder}
                      onChange={(e) => setForm({ ...form, displayOrder: Number(e.target.value) })}
                      className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none font-semibold text-navy-900 focus:border-brand-500 cursor-pointer"
                    >
                      <option value={1}>Slide 1 (First Slide)</option>
                      {sortedBanners.map((_, i) => (
                        <option key={i + 2} value={i + 2}>
                          Slide {i + 2} {i + 1 === sortedBanners.length ? "(Last Slide)" : ""}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Select the slide sequence number. Other banners will auto-shift accordingly.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 sm:pt-6">
                    <input
                      type="checkbox"
                      id="banner_active_checkbox"
                      checked={form.isActive}
                      onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                      className="w-4 h-4 text-brand-600 rounded cursor-pointer"
                    />
                    <label htmlFor="banner_active_checkbox" className="text-xs font-semibold text-navy-900 cursor-pointer">
                      Active & Visible on Homepage
                    </label>
                  </div>
                </div>
              </div>

              {/* Live Image Preview */}
              <div className="flex flex-col">
                <label className="block text-xs font-semibold text-navy-900 mb-1">Live Image Preview</label>
                <div className="flex-1 min-h-[160px] bg-slate-100 border-2 border-dashed border-slate-200 rounded-2xl overflow-hidden flex items-center justify-center relative group">
                  {form.imageUrl ? (
                    <img
                      src={form.imageUrl}
                      alt="Banner Preview"
                      className="w-full h-full object-cover max-h-[220px]"
                      onError={(e) => {
                        e.target.src = "https://res.cloudinary.com/pvzxcmsk/image/upload/v1791020539/banner_5.png.png";
                      }}
                    />
                  ) : (
                    <div className="text-center p-6 text-slate-400">
                      <p className="text-3xl mb-1"><ImageIcon className="h-[1em] w-[1em]" /></p>
                      <p className="text-xs font-semibold">No image URL provided</p>
                      <p className="text-[11px]">Enter image URL above to preview</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy === "add"}
                className="px-5 py-2 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 active:scale-[0.98] rounded-xl shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer transition-all"
              >
                {busy === "add" ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Saving Banner...</span>
                  </>
                ) : (
                  "Save & Publish Banner"
                )}
              </button>
            </div>
          </form>
        )}

        {/* BANNERS LIST GRID - Order sorted sequence */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sortedBanners.map((b, idx) => {
            const isActive = b.isActive !== false;
            const bImg = b.imageUrl || b.img;
            const bTag = b.tag || "HERO BANNER";
            const currentPos = idx + 1; // the saved numbers can have gaps after a delete
            const bTitle = b.title || `Homepage Slide #${currentPos}`;
            const bLink = b.targetUrl || b.link || "/categories";

            return (
              <div
                key={b.id || idx}
                className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between space-y-3 relative overflow-hidden group hover:border-brand-300 hover:shadow-md transition-all"
              >
                <div className="space-y-3">
                  {/* Banner Image Preview */}
                  <div className="relative aspect-[16/8] rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                    <img
                      src={bImg}
                      alt={bTitle}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.target.src = "https://res.cloudinary.com/pvzxcmsk/image/upload/v1791020539/banner_5.png.png";
                      }}
                    />
                    <span className={`absolute top-2 right-2 text-[11px] font-semibold px-2 py-0.5 rounded-full shadow-xs ${isActive ? "bg-emerald-600 text-white" : "bg-slate-700 text-white"}`}>
                      {isActive ? "Active" : "Inactive"}
                    </span>
                    <span className="absolute bottom-2 left-2 text-[11px] font-semibold bg-navy-950/85 text-white px-2.5 py-1 rounded-lg flex items-center">
                      Slide #{currentPos}
                    </span>
                  </div>

                  {/* Slider Sequence Position Control Dropdown & Quick Shift Buttons */}
                  <div className="flex flex-wrap items-center justify-between bg-slate-50 border border-slate-200/90 rounded-xl p-2 gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-navy-900 shrink-0">Slider No:</span>
                      <select
                        value={currentPos}
                        disabled={busy !== null}
                        onChange={(e) => move(b, Number(e.target.value))}
                        className="bg-white text-navy-950 font-semibold text-xs px-2.5 py-1 rounded-lg border border-slate-300 outline-none cursor-pointer focus:ring-2 focus:ring-brand-500 shadow-2xs"
                        title="Slide Number"
                      >
                        {sortedBanners.map((_, sIdx) => (
                          <option key={sIdx + 1} value={sIdx + 1}>
                            Slide {sIdx + 1} {sIdx === 0 ? "(First)" : ""}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0 || busy !== null}
                        onClick={() => move(b, idx)}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-white hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer active:scale-[0.98] transition-all shadow-2xs"
                        title="Move Up"
                      >
                        Move up
                      </button>
                      <button
                        type="button"
                        disabled={idx === sortedBanners.length - 1 || busy !== null}
                        onClick={() => move(b, idx + 2)}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-white hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer active:scale-[0.98] transition-all shadow-2xs"
                        title="Move Down"
                      >
                        Move down
                      </button>
                    </div>
                  </div>

                  {/* Details */}
                  <div>
                    <span className="text-[11px] font-semibold text-brand-600 block">
                      {bTag}
                    </span>
                    <h3 className="font-semibold text-navy-900 text-sm tracking-tight line-clamp-1 mt-0.5">
                      {bTitle}
                    </h3>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-1">
                      <span className="text-slate-400 font-mono text-[11px]">Link:</span>
                      <span className="bg-slate-100 text-slate-700 font-mono text-[11px] px-2 py-0.5 rounded-md truncate max-w-[200px]">
                        {bLink}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-1.5">
                  <button
                    disabled={busy === b.id}
                    onClick={() => run(b.id, () => toggleBannerActive(b))}
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                      isActive
                        ? "bg-amber-50 text-amber-700 hover:bg-amber-100"
                        : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    }`}
                  >
                    {isActive ? "Hide / Inactive" : "Show / Activate"}
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setEditing({ ...b, imageUrl: bImg, targetUrl: bLink, isActive, displayOrder: currentPos })}
                      className="text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg px-2.5 py-1 cursor-pointer active:scale-[0.98] transition-all"
                    >
                      Edit
                    </button>
                    <button
                      disabled={busy === `delete ${b.id}`}
                      onClick={() => askDelete(b)}
                      className="text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg px-2.5 py-1 cursor-pointer disabled:opacity-50 flex items-center gap-1 active:scale-[0.98] transition-all"
                    >
                      {busy === `delete ${b.id}` ? (
                        <>
                          <span className="w-3 h-3 border-2 border-rose-600 border-t-transparent rounded-full animate-spin" />
                          <span>...</span>
                        </>
                      ) : (
                        "Delete"
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {editing && (
        <div className="bc-fade-in fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bc-pop-in bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-semibold text-navy-900 text-base">Edit Homepage Banner</h3>
              <button onClick={() => setEditing(null)} className="text-slate-400 hover:text-navy-900 text-lg leading-none cursor-pointer"><CloseIcon className="h-4 w-4" /></button>
            </div>
            <form onSubmit={editSubmit} className="space-y-4">
              {/* Image Preview */}
              <div className="aspect-[5/2] rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                <img
                  src={editing.imageUrl}
                  alt="Banner Preview"
                  className="w-full h-full object-contain"
                  onError={(e) => {
                    e.target.src = "https://res.cloudinary.com/pvzxcmsk/image/upload/v1791020539/banner_5.png.png";
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">Banner Image URL *</label>
                <input
                  type="url"
                  required
                  value={editing.imageUrl}
                  onChange={(e) => setEditing({ ...editing, imageUrl: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-medium focus:border-brand-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-navy-900 mb-1">Tag / Small Header</label>
                  <input
                    type="text"
                    value={editing.tag || ""}
                    onChange={(e) => setEditing({ ...editing, tag: e.target.value.toUpperCase() })}
                    className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-semibold uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-navy-900 mb-1">Main Heading</label>
                  <input
                    type="text"
                    value={editing.title || ""}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">Click Redirect Link</label>
                <input
                  type="text"
                  value={editing.targetUrl || ""}
                  onChange={(e) => setEditing({ ...editing, targetUrl: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-medium"
                />
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {["/services/construction", "/categories", "/categories?cat=Cement", "/categories?cat=Paints", "/categories?cat=Steel"].map((path) => (
                    <button
                      key={path}
                      type="button"
                      onClick={() => setEditing({ ...editing, targetUrl: path })}
                      className="text-[11px] font-semibold bg-slate-100 hover:bg-brand-50 hover:text-brand-600 text-slate-600 px-2 py-0.5 rounded-md cursor-pointer"
                    >
                      {path}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-navy-900 mb-1">
                    Slider Position (Slide Number)
                  </label>
                  <select
                    value={editing.displayOrder || 1}
                    onChange={(e) => setEditing({ ...editing, displayOrder: Number(e.target.value) })}
                    className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none font-semibold text-navy-900 focus:border-brand-500 cursor-pointer"
                  >
                    {sortedBanners.map((_, i) => (
                      <option key={i + 1} value={i + 1}>
                        Slide {i + 1} {i === 0 ? "(First Slide)" : ""}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Changing position will reorder the other slides accordingly.
                  </p>
                </div>

                <div className="flex items-center gap-2 sm:pt-6">
                  <input
                    type="checkbox"
                    id="edit_banner_active"
                    checked={editing.isActive !== false}
                    onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                    className="w-4 h-4 text-brand-600 rounded cursor-pointer"
                  />
                  <label htmlFor="edit_banner_active" className="text-xs font-semibold text-navy-900 cursor-pointer">
                    Active & Visible on Homepage
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy === "edit"}
                  className="px-5 py-2 text-xs font-semibold text-white bg-brand-500 rounded-xl hover:bg-brand-600 shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer active:scale-[0.98] transition-all"
                >
                  {busy === "edit" ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    "Save Changes"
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
