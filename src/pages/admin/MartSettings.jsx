import { useId, useState } from "react";
import { useAdmin } from "../../context/AdminContext";
import { useAlert } from "../../context/AlertContext";
import { MARTS } from "../../config/marts";

/** On/off and minimum order for each mart (docs/rules.md 6.7) */
export default function MartSettings() {
  const { marts } = useAdmin();
  const known = marts.filter((m) => MARTS[m.slug]);
  if (known.length === 0) return null;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <h2 className="text-base font-semibold tracking-tight text-navy-950 sm:text-lg">Marts</h2>
      <p className="text-xs text-slate-500">While a mart is on, every shop&apos;s order of that material must reach the minimum.</p>
      <div className="mt-3 divide-y divide-slate-100">
        {known.map((m) => <MartRow key={m.slug} mart={m} />)}
      </div>
    </section>
  );
}

function MartRow({ mart }) {
  const { updateMart } = useAdmin();
  const { showAlert } = useAlert();
  const { name, unit } = MARTS[mart.slug];
  const inputId = useId();
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const value = draft ?? String(mart.minQty);
  const changed = value !== String(mart.minQty);

  const save = async (changes) => {
    setSaving(true);
    try {
      await updateMart(mart.slug, changes);
      if (changes.minQty !== undefined) setDraft(null);
    } catch (err) {
      showAlert({ title: `Couldn't save ${name}`, message: err.message, type: "error" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-3">
      <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold text-navy-950">
        <input
          type="checkbox" role="switch" checked={mart.isActive} disabled={saving}
          onChange={(e) => save({ isActive: e.target.checked })}
          className="h-5 w-5 cursor-pointer accent-emerald-600"
        />
        {name}
        <span className={`text-xs font-medium ${mart.isActive ? "text-emerald-700" : "text-slate-500"}`}>{mart.isActive ? "On" : "Off"}</span>
      </label>
      <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); save({ minQty: Number(value) }); }}>
        <label htmlFor={inputId} className="text-xs text-slate-600">Minimum order</label>
        <input
          id={inputId} inputMode="numeric" value={value} disabled={saving}
          onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 5))}
          className="h-11 w-24 rounded-xl border border-slate-200 bg-white px-3 text-right text-sm font-semibold tabular-nums text-navy-950 focus:border-brand-500"
        />
        <span className="text-xs text-slate-600">{unit}</span>
        <button
          type="submit" disabled={!changed || saving}
          className="h-11 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700 active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </form>
    </div>
  );
}
