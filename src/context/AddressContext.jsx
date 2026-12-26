import { createContext, useContext, useEffect, useState } from "react";
import { authFetch } from "../config/authFetch";
import { useAuth } from "./AuthContext";
import { API_BASE_URL } from "../config/api";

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

  const getDeletedStorageKey = () => {
    const uKey = user?.phone ? user.phone.replace(/\D/g, "") : user?.id || "guest";
    return `buildcity_deleted_addrs_${uKey}`;
  };

  const getDeletedKeys = () => {
    try {
      const saved = localStorage.getItem(getDeletedStorageKey());
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  };

  const addDeletedKey = (key) => {
    if (!key || typeof key !== "string") return;
    try {
      const set = getDeletedKeys();
      set.add(key.toLowerCase().trim());
      localStorage.setItem(getDeletedStorageKey(), JSON.stringify(Array.from(set)));
    } catch {}
  };

  // An address typed in again after being deleted must show up again
  const forgetDeletedStreet = (street) => {
    const set = getDeletedKeys();
    if (!set.delete(String(street || "").toLowerCase().trim())) return;
    try {
      localStorage.setItem(getDeletedStorageKey(), JSON.stringify(Array.from(set)));
    } catch {}
  };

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
          const deletedSet = getDeletedKeys();
          const formatted = dbList
            .map((a) => ({
              id: a.id,
              fullName: a.fullName || user.name || "Customer",
              phone: a.phone || user.phone || "",
              line: a.street,
              street: a.street,
              city: a.city,
              state: a.state || "Uttar Pradesh",
              pincode: a.pincode,
              isDefault: Boolean(a.isDefault),
            }))
            .filter((a) => {
              const streetKey = (a.street || a.line || "").toLowerCase().trim();
              return !deletedSet.has(a.id) && !deletedSet.has(streetKey);
            });

          const cleanList = sanitizeAddressList(formatted);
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

  const addAddress = async (addr) => {
    setIsSavingAddress(true);
    const tempId = "addr-" + Date.now();
    const formattedAddr = {
      id: tempId,
      fullName: addr.fullName || user?.name || "Customer",
      phone: addr.phone || user?.phone || "",
      line: addr.street || addr.line,
      street: addr.street || addr.line,
      city: addr.city || "Mirzapur",
      state: addr.state || "Uttar Pradesh",
      pincode: addr.pincode || "221001",
      isDefault: addr.isDefault ?? true,
    };
    forgetDeletedStreet(formattedAddr.street);

    // pehle local state update karte hai taaki UI fast rahe
    setAddresses((prev) => {
      const updated = formattedAddr.isDefault
        ? prev.map((a) => ({ ...a, isDefault: false }))
        : prev;
      const combined = [...updated, formattedAddr];
      if (addressStorageKey) {
        try {
          localStorage.setItem(addressStorageKey, JSON.stringify(combined));
        } catch {}
      }
      return combined;
    });

    // ab database me naya address save karne ke liye api call bhejte hai
    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/addresses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user?.id,
          fullName: formattedAddr.fullName,
          phone: formattedAddr.phone,
          street: formattedAddr.street,
          city: formattedAddr.city,
          state: formattedAddr.state,
          pincode: formattedAddr.pincode,
        }),
      });

      if (res.ok) {
        const dbCreated = await res.json();
        if (dbCreated && dbCreated.id) {
          const finalObj = { ...formattedAddr, id: dbCreated.id };
          setAddresses((prev) =>
            prev.map((a) => (a.id === tempId ? finalObj : a))
          );
          return finalObj;
        }
      }
      if (res.status === 400) {
        // The server did not accept these details: take the address off the list and let the form say why
        const data = await res.json().catch(() => ({}));
        setAddresses((prev) => prev.filter((a) => a.id !== tempId));
        throw Object.assign(new Error(data.error || "Please check the address."), { refused: true });
      }
    } catch (err) {
      if (err.refused) throw err;
      console.warn("DB Address insert note:", err.message);
    } finally {
      setIsSavingAddress(false);
    }

    return formattedAddr;
  };

  const updateAddress = async (id, updates) => {
    setIsSavingAddress(true);
    const targetStreet = (updates.street || updates.line || "").toLowerCase().trim();
    const targetCity = (updates.city || "").toLowerCase().trim();
    const shouldBeDefault = Boolean(updates.isDefault);

    // local state aur storage me turant address update karte hai
    setAddresses((prev) => {
      const updated = prev.map((a) => {
        const aStreet = (a.street || a.line || "").toLowerCase().trim();
        const aCity = (a.city || "").toLowerCase().trim();
        const isMatch =
          (id && String(a.id) === String(id)) ||
          (targetStreet && aStreet === targetStreet && (!targetCity || aCity === targetCity));

        if (isMatch) {
          return {
            ...a,
            ...updates,
            line: updates.line || updates.street || a.line,
            street: updates.street || updates.line || a.street,
            isDefault: shouldBeDefault,
          };
        }
        return {
          ...a,
          isDefault: shouldBeDefault ? false : a.isDefault,
        };
      });

      const def = updated.filter((a) => a.isDefault);
      const nonDef = updated.filter((a) => !a.isDefault);
      const sorted = [...def, ...nonDef];

      if (addressStorageKey) {
        try {
          localStorage.setItem(addressStorageKey, JSON.stringify(sorted));
        } catch {}
      }
      return sorted;
    });

    // database me address update sync karte hai
    try {
      if (id && id.length > 10 && !id.startsWith("addr-") && !id.startsWith("addr_")) {
        const res = await authFetch(`${API_BASE_URL}/api/v1/addresses/${encodeURIComponent(id)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: updates.fullName,
            phone: updates.phone,
            street: updates.street || updates.line,
            city: updates.city,
            state: updates.state,
            pincode: updates.pincode,
            isDefault: updates.isDefault,
          }),
        });
        if (res.status === 400) {
          const data = await res.json().catch(() => ({}));
          fetchDbAddresses();
          throw Object.assign(new Error(data.error || "Please check the address."), { refused: true });
        }
      }
    } catch (err) {
      if (err.refused) throw err;
      console.warn("DB address update note:", err.message);
    } finally {
      setIsSavingAddress(false);
    }
  };

  const removeAddress = async (id) => {
    const target = addresses.find((a) => a.id === id);
    const streetStr = target?.street || target?.line || "";

    addDeletedKey(id);
    if (streetStr) addDeletedKey(streetStr);

    setAddresses((prev) => {
      const updated = prev.filter(
        (a) =>
          a.id !== id &&
          (!streetStr || (a.street || a.line || "").toLowerCase().trim() !== streetStr.toLowerCase().trim())
      );
      if (addressStorageKey) {
        try {
          localStorage.setItem(addressStorageKey, JSON.stringify(updated));
        } catch {}
      }
      return updated;
    });

    try {
      const url = `${API_BASE_URL}/api/v1/addresses/${encodeURIComponent(id)}?street=${encodeURIComponent(streetStr)}`;
      await authFetch(url, { method: "DELETE" });
    } catch (err) {
      console.warn("DB address delete note:", err.message);
    }
  };

  const setDefault = async (id, targetAddr = null) => {
    const targetStreet = (targetAddr?.street || targetAddr?.line || "").toLowerCase().trim();
    const targetCity = (targetAddr?.city || "").toLowerCase().trim();

    // turant address ko state aur storage me default mark karte hai
    setAddresses((prev) => {
      const updated = prev.map((a) => {
        const aStreet = (a.street || a.line || "").toLowerCase().trim();
        const aCity = (a.city || "").toLowerCase().trim();
        const isMatch =
          (id && String(a.id) === String(id)) ||
          (targetStreet && aStreet === targetStreet && (!targetCity || aCity === targetCity));
        return {
          ...a,
          isDefault: Boolean(isMatch),
        };
      });

      const def = updated.filter((a) => a.isDefault);
      const nonDef = updated.filter((a) => !a.isDefault);
      const sorted = [...def, ...nonDef];

      if (addressStorageKey) {
        try {
          localStorage.setItem(addressStorageKey, JSON.stringify(sorted));
        } catch {}
      }
      return sorted;
    });

    // background me database se bhi default address update karte hai
    try {
      if (id && id.length > 10 && !id.startsWith("addr-") && !id.startsWith("addr_")) {
        await authFetch(`${API_BASE_URL}/api/v1/addresses/${encodeURIComponent(id)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isDefault: true }),
        });
      }
    } catch (err) {
      console.warn("Set default address API note:", err.message);
    }
  };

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