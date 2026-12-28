import { useState } from "react";
import AddressForm from "../address/AddressForm";
import SlideSheet from "../ui/SlideSheet";
import { PlusIcon } from "../ui/Icons";

const SHOWN = 3;
const ACTION = "inline-flex h-11 cursor-pointer items-center gap-1.5 text-sm font-semibold text-brand-700 transition-colors hover:text-brand-600";

function Choice({ address, checked, disabled, note, onSelect, onEdit }) {
  return (
    <li className={`flex items-start gap-2 rounded-xl transition-colors ${checked ? "bg-cement-50 ring-2 ring-inset ring-navy-950" : "ring-1 ring-inset ring-cement-200"}`}>
      <label className={`flex min-w-0 flex-1 items-start gap-3 p-4 ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}>
        <input type="radio" name="address" checked={checked} disabled={disabled} onChange={onSelect} className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-navy-950 disabled:cursor-not-allowed" />
        <span className={`min-w-0 text-sm leading-snug ${disabled ? "text-slate-500" : "text-slate-700"}`}>
          <span className={`block text-[15px] font-semibold ${disabled ? "" : "text-navy-950"}`}>{address.fullName}</span>
          <span className="mt-1 block break-words">{address.street}, {address.city} {address.pincode}</span>
          {address.phone && <span className="mt-1 block tabular-nums">{address.phone}</span>}
          {note && <span className="mt-1 block font-medium text-amber-800">{note}</span>}
        </span>
      </label>
      {checked && onEdit && (
        <button type="button" onClick={onEdit} aria-label={`Edit the address of ${address.fullName}`} className={`${ACTION} shrink-0 px-4 pt-1`}>Edit</button>
      )}
    </li>
  );
}

/**
 * Where the order goes: the saved addresses to choose from, or the form right on the page when there is none yet.
 * form: from useAddressForm(); sheet: null, "new", or the saved address being corrected.
 */
export default function DeliverTo({ addresses, selectedId, canDeliver, district, loading, form, sheet, saving, error, onSelect, onSave, onAdd, onEdit, onCloseSheet }) {
  const [showAll, setShowAll] = useState(false);
  const inDistrict = addresses.filter(canDeliver);
  // Those that can be used come first, and the chosen one is never hidden behind "Show all"
  const sorted = [...inDistrict, ...addresses.filter((a) => !canDeliver(a))];
  const shown = showAll ? sorted : sorted.filter((a, i) => i < SHOWN || a.id === selectedId);
  const editing = sheet && sheet !== "new";

  return (
    <section aria-labelledby="deliver-to">
      <h2 id="deliver-to" className="display text-[23px] text-navy-950">Deliver to</h2>
      {addresses.length === 0 && loading ? (
        <div role="status" aria-label="Loading your addresses" className="mt-4 h-28 animate-pulse rounded-xl bg-cement-100" />
      ) : addresses.length === 0 ? (
        <div className="mt-4">
          <AddressForm form={form} district={district} submitLabel="Save this address" quiet saving={saving} error={error} onSave={onSave} />
        </div>
      ) : (
        <>
          <ul className="mt-4 space-y-2.5">
            {shown.map((a) => (
              <Choice
                key={a.id} address={a} checked={selectedId === a.id} disabled={!canDeliver(a)}
                note={canDeliver(a) ? "" : `Not in ${district}`} onSelect={() => onSelect(a.id)} onEdit={() => onEdit(a)}
              />
            ))}
          </ul>
          {inDistrict.length === 0 && <p className="mt-3 text-sm leading-snug text-amber-900">None of your saved addresses is in {district}. Add one to order from here.</p>}
          <div className="mt-1 flex flex-wrap gap-x-6">
            <button type="button" onClick={onAdd} className={ACTION}><PlusIcon className="h-4 w-4" strokeWidth={2.4} /> {inDistrict.length === 0 ? `Add an address in ${district}` : "Add another address"}</button>
            {shown.length < sorted.length && <button type="button" onClick={() => setShowAll(true)} className={ACTION}>Show all {sorted.length}</button>}
          </div>
        </>
      )}
      <SlideSheet open={Boolean(sheet) && addresses.length > 0} onClose={onCloseSheet} backdropCloses={false} labelledBy="address-sheet-title">
        <h2 id="address-sheet-title" className="display mb-5 pr-12 text-[26px] text-navy-950">{editing ? "Edit address" : "New address"}</h2>
        <AddressForm form={form} district={(editing && sheet.city) || district} submitLabel={editing ? "Save changes" : "Save address"} saving={saving} error={error} onSave={onSave} />
      </SlideSheet>
    </section>
  );
}
