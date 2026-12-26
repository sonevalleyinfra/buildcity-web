import { createContext, useContext, useEffect, useState } from "react";
import { authFetch } from "../config/authFetch";
import { useAuth } from "./AuthContext";
import { API_BASE_URL } from "../config/api";
import { saveToServer } from "../config/saveToServer";

const AddressContext = createContext(null);

export function AddressProvider({ children }) {
  const { user } = useAuth();
  const [addresses, setAddresses] = useState([]);
  const [isAddressLoading, setIsAddressLoading] = useState(false);
  const [isSavingAddress, setIsSavingAddress] = useState(false);

  // user ya guest ke liye alag storage key generate karte hai
  const addressStorageKey = user?.phone
    ? `buildcity_addresses_${user.phone.replace(/\D/g, "")}`
    : user?.id
    ? `buildcity_addresses_${user.id}`
    : "buildcity_addresses_guest";

  // purana global key agar bacha ho toh safely clear kar dete hai
  useEffect(() => {
    try {
      localStorage.removeItem("buildcity_addresses");
    } catch {}
  }, []);

  const fromServer = (a) => ({
    id: a.id,
    fullName: a.fullName || user?.name || "Customer",
    phone: a.phone || user?.phone || "",
    line: a.street,
    street: a.street,
    city: a.city,
    state: a.state || "Uttar Pradesh",
    pincode: a.pincode,
    isDefault: Boolean(a.isDefault),
  });

  const sanitizeAddressList = (list) => {
    if (!Array.isArray(list)) return [];
    const unique = Array.from(
      new Map(
        list.map((a) => {
          const key = a.id || `${(a.street || a.line || "").toLowerCase().trim()}_${(a.city || "").toLowerCase().trim()}_${(a.pincode || "").trim()}`;
          return [key, a];
        })
      ).values()
    );

    let defaultAssigned = false;
    const withOneDefault = unique.map((a) => {
      if (a.isDefault && !defaultAssigned) {
        defaultAssigned = true;
        return { ...a, isDefault: true };
      }
      return { ...a, isDefault: false };
    });

    if (!defaultAssigned && withOneDefault.length > 0) {
      withOneDefault[0].isDefault = true;
    }

    return withOneDefault;
  };

  // database se saved addresses fetch karke local storage me sync kar rahe hai
  const fetchDbAddresses = async () => {
    const token = typeof window !== "undefined" ? localStorage.getItem("buildcity_token") : null;
    if (!user || !token) return;
    const userKey = user.phone || user.id;
    if (!userKey) return;

    try {
      setIsAddressLoading(true);
      const res = await authFetch(`${API_BASE_URL}/api/v1/addresses/me`);
      if (res.ok) {
        const dbList = await res.json();
        if (Array.isArray(dbList)) {
          const cleanList = sanitizeAddressList(dbList.map(fromServer));
          setAddresses(cleanList);
          if (addressStorageKey) {
            try {
              localStorage.setItem(addressStorageKey, JSON.stringify(cleanList));
            } catch {}
          }
        }
      }
    } catch (err) {
      console.warn("DB address fetch note:", err.message);
    } finally {
      setIsAddressLoading(false);
    }
  };

  // jab user ya storage key badle toh addresses dobara load karo
  useEffect(() => {
    // admin ya vendor jaise partner accounts ke paas delivery address nahi hota
    const isPartner = ["admin", "dr", "vendor"].includes(String(user?.role || "").toLowerCase());
    if (isPartner || !addressStorageKey || addressStorageKey === "buildcity_addresses_guest") {
      setAddresses([]);
      return;
    }

    const saved = localStorage.getItem(addressStorageKey);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const clean = (Array.isArray(parsed) ? parsed : []).filter(
          (a) => a.line && !a.line.includes("House No. 12, Lanka Road") && a.id !== "addr1"
        );
        setAddresses(sanitizeAddressList(clean));
      } catch {
        setAddresses([]);
      }
    }

    fetchDbAddresses();
  }, [user, addressStorageKey]);

  // addresses ko user ki specific storage key me save karte hai
  useEffect(() => {
    if (addressStorageKey && addressStorageKey !== "buildcity_addresses_guest") {
      localStorage.setItem(addressStorageKey, JSON.stringify(addresses));
    }
  }, [addresses, addressStorageKey]);

  // Every change below waits for the server and throws an Error to show, so the list never says something that isn't saved.
  const saving = async (work) => {
    setIsSavingAddress(true);
    try {
      return await work();
    } finally {
      setIsSavingAddress(false);
    }
  };

  // Puts a saved address into the list; only one can be the default
  const showSaved = (saved) => {
    const row = fromServer(saved);
    setAddresses((prev) => {
      const others = prev.filter((a) => a.id !== row.id).map((a) => (row.isDefault ? { ...a, isDefault: false } : a));
      return sanitizeAddressList(row.isDefault ? [row, ...others] : [...others, row]);
    });
    return row;
  };

  const addAddress = (addr) =>
    saving(async () => showSaved(await saveToServer("POST", "/api/v1/addresses", {
      fullName: addr.fullName || user?.name || "Customer",
      phone: addr.phone || user?.phone || "",
      street: addr.line,
      city: addr.city,
      state: addr.state || "Uttar Pradesh",
      pincode: addr.pincode,
      isDefault: addr.isDefault ?? true,
    })));

  const updateAddress = (id, changes) =>
    saving(async () => showSaved(await saveToServer("PUT", `/api/v1/addresses/${encodeURIComponent(id)}`, {
      fullName: changes.fullName,
      phone: changes.phone,
      street: changes.line,
      city: changes.city,
      state: changes.state,
      pincode: changes.pincode,
      isDefault: changes.isDefault,
    })));

  const removeAddress = (id) =>
    saving(async () => {
      // The list shows an address saved twice as one, so its copies go with it
      const placeOf = (a) => [a.street, a.city, a.pincode].map((v) => String(v || "").toLowerCase().trim()).join("_");
      const target = addresses.find((a) => a.id === id);
      const copies = target ? addresses.filter((a) => placeOf(a) === placeOf(target)) : [{ id }];
      for (const copy of copies) {
        try {
          await saveToServer("DELETE", `/api/v1/addresses/${encodeURIComponent(copy.id)}`);
        } catch (err) {
          if (err.status !== 404) throw err; // 404: already deleted, for example on another phone
        }
        setAddresses((prev) => prev.filter((a) => a.id !== copy.id));
      }
    });

  const setDefault = (id) => updateAddress(id, { isDefault: true });

  return (
    <AddressContext.Provider
      value={{
        addresses,
        isAddressLoading,
        isSavingAddress,
        addAddress,
        updateAddress,
        removeAddress,
        setDefault,
        fetchDbAddresses,
      }}
    >
      {children}
    </AddressContext.Provider>
  );
}

export function useAddresses() {
  const ctx = useContext(AddressContext);
  if (!ctx) throw new Error("useAddresses must be used inside AddressProvider");
  return ctx;
}