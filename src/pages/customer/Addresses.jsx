import { useMemo, useRef, useState } from "react";
import Navbar from "../../components/Navbar";
import AddressForm from "../../components/address/AddressForm";
import useAddressForm from "../../components/address/useAddressForm";
import EmptyState from "../../components/ui/EmptyState";
import { CheckIcon, MapIcon, PlusIcon } from "../../components/ui/Icons";
import MobileHeader from "../../components/ui/MobileHeader";
import SlideSheet from "../../components/ui/SlideSheet";
import { useAddresses } from "../../context/AddressContext";
import { useAlert } from "../../context/AlertContext";
import { useAuth } from "../../context/AuthContext";
import { useRegion } from "../../context/RegionContext";
import { realName } from "../../utils/customerName";
import usePageTitle from "../../utils/usePageTitle";

const ACTION = "inline-flex h-11 cursor-pointer items-center rounded-lg px-3 text-sm font-semibold transition-colors";

export default function Addresses() {
  const { showConfirm, showAlert } = useAlert();
  const { addresses, isAddressLoading, addAddress, updateAddress, removeAddress, setDefault, isSavingAddress } = useAddresses();
  const { user, updateProfile } = useAuth();
  const { region } = useRegion();
  const district = region?.name || "Varanasi";
  usePageTitle("Saved addresses");

  const uniqueAddresses = useMemo(() => {
    const map = new Map();
    (addresses || []).forEach((a) => {
      const cleanStreet = (a.street || a.line || "").toLowerCase().trim();
      const cleanCity = (a.city || "").toLowerCase().trim();
      const cleanPin = (a.pincode || "").trim();
      const key = `${cleanStreet}_${cleanCity}_${cleanPin}`;

      if (!map.has(key)) {
        map.set(key, a);
      } else if (a.isDefault) {
        map.set(key, a);
      }
    });

    const list = Array.from(map.values());
    let defaultAssigned = false;
    const sanitized = list.map((a) => {
      if (a.isDefault && !defaultAssigned) {
        defaultAssigned = true;
        return { ...a, isDefault: true };
      }
      return { ...a, isDefault: false };
    });

    if (!defaultAssigned && sanitized.length > 0) {
      sanitized[0].isDefault = true;
    }

    return sanitized.sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0));
  }, [addresses]);

  const form = useAddressForm();
  const [sheet, setSheet] = useState(null); // "new", or the address being edited
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const statusTimer = useRef(null);
  const editing = sheet && sheet !== "new" ? sheet : null;

  const showStatus = (text) => {
    setStatus(text);
    clearTimeout(statusTimer.current);
    statusTimer.current = setTimeout(() => setStatus(""), 3500);
  };
  const openSheet = (address) => {
    form.reset(address === "new" ? { fullName: realName(user?.name), phone: user?.phone } : { ...address, fullName: realName(address.fullName) || realName(user?.name), line: address.line || address.street });
    setError("");
    setSheet(address);
  };

  const save = async (typed) => {
    setError("");
    if (!realName(user?.name)) updateProfile({ name: typed.fullName }).catch(() => null);
    try {
      if (editing) await updateAddress(editing.id, typed);
      else await addAddress({ ...typed, city: district, state: "Uttar Pradesh" });
      showStatus(editing ? "Address updated" : "Address added");
      setSheet(null);
    } catch (err) {
      setError(`Address not saved. ${err.message || "Please try again."}`);
    }
  };

  const confirmRemove = (a) =>
    showConfirm({
      title: "Delete this address?",
      message: `${a.line || a.street || "This address"}, ${a.city || ""} will be removed from your saved addresses.`,
      type: "warning",
      confirmText: "Delete",
      cancelText: "Keep",
      onConfirm: () =>
        removeAddress(a.id)
          .then(() => showStatus("Address deleted"))
          .catch((err) => showAlert({ title: "Address not deleted", message: err.message, type: "warning", buttonText: "OK" })),
    });
  const makeDefault = (a) =>
    setDefault(a.id)
      .then(() => showStatus("Main address changed"))
      .catch((err) => showAlert({ title: "Main address not changed", message: err.message, type: "warning", buttonText: "OK" }));

  return (
    <div data-storefront className="min-h-screen w-full max-w-full overflow-x-clip bg-white pb-28 lg:pb-16">
      <div className="hidden lg:block"><Navbar /></div>
      <MobileHeader title="Saved addresses" fallback="/profile" />

      <main className="bc-fade-in mx-auto max-w-2xl px-4 pt-5 sm:px-6 lg:pt-8">
        <h1 className="display mb-7 hidden text-[40px] text-navy-950 lg:block">Saved addresses</h1>
        <div role="status">
          {status && (
            <p className="bc-rise-in mb-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
              <CheckIcon className="h-4 w-4 shrink-0 text-emerald-700" strokeWidth={2.4} /> {status}
            </p>
          )}
        </div>

        {uniqueAddresses.length === 0 && isAddressLoading ? (
          <div role="status" aria-label="Loading your addresses" className="bc-skeleton h-32 rounded-2xl" />
        ) : uniqueAddresses.length === 0 ? (
          <EmptyState
            icon={MapIcon} title="No saved addresses" description="Add your site once, then pick it at checkout."
            actionLabel="Add new address" onAction={() => openSheet("new")}
          />
        ) : (
          <>
            <ul className="divide-y divide-cement-200 border-t-2 border-navy-950">
              {uniqueAddresses.map((a) => (
                <li key={a.id} className="py-4">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-[15px] font-semibold text-navy-950">
                    <span className="min-w-0 break-words">{a.fullName || user?.name || "Customer"}</span>
                    {a.isDefault && uniqueAddresses.length > 1 && <span className="text-[13px] font-medium text-emerald-700">Main address</span>}
                  </p>
                  <p className="mt-1 break-words text-sm leading-relaxed text-slate-700">{a.line || a.street}</p>
                  <p className="text-sm leading-relaxed text-slate-700 tabular-nums">{a.city} {a.pincode}</p>
                  {(a.phone || user?.phone) && <p className="text-sm leading-relaxed text-slate-700 tabular-nums">{a.phone || user?.phone}</p>}
                  <div className="-ml-3 mt-1 flex flex-wrap items-center">
                    <button type="button" onClick={() => openSheet(a)} aria-label={`Edit address ${a.line || a.street}`} className={`${ACTION} text-brand-700 hover:bg-brand-50`}>Edit</button>
                    <button type="button" onClick={() => confirmRemove(a)} aria-label={`Delete address ${a.line || a.street}`} className={`${ACTION} text-rose-700 hover:bg-rose-50`}>Delete</button>
                    {!a.isDefault && <button type="button" disabled={isSavingAddress} onClick={() => makeDefault(a)} className={`${ACTION} text-slate-700 hover:bg-cement-100`}>Make it the main one</button>}
                  </div>
                </li>
              ))}
            </ul>
            <button
              type="button" onClick={() => openSheet("new")}
              className="mt-2 inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-cement-100 px-5 text-[15px] font-semibold text-navy-950 transition-colors hover:bg-cement-200 active:scale-[0.98] sm:w-auto"
            >
              <PlusIcon className="h-[18px] w-[18px]" strokeWidth={2.2} /> Add new address
            </button>
          </>
        )}
      </main>

      <SlideSheet open={Boolean(sheet)} onClose={() => setSheet(null)} backdropCloses={false} labelledBy="address-title">
        <h2 id="address-title" className="display mb-5 pr-12 text-[26px] text-navy-950">{editing ? "Edit address" : "New address"}</h2>
        <AddressForm form={form} district={editing?.city || district} submitLabel={editing ? "Save changes" : "Save address"} saving={isSavingAddress} error={error} onSave={save}>
          {uniqueAddresses.length > 0 && !editing?.isDefault && (
            <label className="flex min-h-11 cursor-pointer select-none items-center gap-3 text-[15px] text-navy-950">
              <input type="checkbox" checked={form.values.isDefault} onChange={(e) => form.set("isDefault", e.target.checked)} className="h-5 w-5 cursor-pointer accent-navy-950" />
              Use this as my main address
            </label>
          )}
        </AddressForm>
      </SlideSheet>
    </div>
  );
}
