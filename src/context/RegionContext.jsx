import { districtFee } from "../utils/orderTotals";
import { authFetch } from "../config/authFetch";
import { createContext, useContext, useEffect, useState } from "react";
import { API_BASE_URL } from "../config/api";
import { pickServedRegion } from "../utils/servedRegion";

const RegionContext = createContext(null);
const STORAGE_KEY = "buildcity_region";
const LOCATION_CHOSEN_KEY = "buildcity_location_selected";

const DEFAULT_REGIONS = [
  { id: "2ab0f187-d170-4432-8eef-e0ac31ed21c3", name: "Varanasi", state: "Uttar Pradesh", baseDeliveryCharge: 49, priceFactor: 1 },
  { id: "aca42de5-60cd-4dbe-9580-b3d10df6d6ff", name: "Jaunpur", state: "Uttar Pradesh", baseDeliveryCharge: 78, priceFactor: 1 },
  { id: "af4bf0c4-389a-4f89-aea2-35b2700bf1e6", name: "Mirzapur", state: "Uttar Pradesh", baseDeliveryCharge: 95, priceFactor: 1 },
  { id: "dc928ebc-b243-4246-989b-c45fd9a27eaf", name: "Prayagraj", state: "Uttar Pradesh", baseDeliveryCharge: 49, priceFactor: 1 },
];

export function RegionProvider({ children }) {
  const [hasExplicitlySelectedLocation, setHasExplicitlySelectedLocation] = useState(() => {
    try {
      return localStorage.getItem(LOCATION_CHOSEN_KEY) === "true";
    } catch {
      return false;
    }
  });

  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);

  const [cachedRegions] = useState(() => {
    try {
      const saved = localStorage.getItem("buildcity_all_regions");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return null;
  });

  const [regions, setRegions] = useState(cachedRegions || DEFAULT_REGIONS);
  // The list is "known" once it came from the server (now or on an earlier visit),
  // and "settled" once this visit's request has finished either way.
  const [regionsKnown, setRegionsKnown] = useState(Boolean(cachedRegions));
  const [regionsSettled, setRegionsSettled] = useState(false);

  const [region, setRegionState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        if (saved.startsWith("{")) {
          const parsed = JSON.parse(saved);
          if (parsed && parsed.name) return parsed;
        }
        if (typeof saved === "string" && saved.trim()) {
          const name = saved.charAt(0).toUpperCase() + saved.slice(1);
          return { id: saved.toLowerCase(), name, state: "Uttar Pradesh", baseDeliveryCharge: 49, priceFactor: 1 };
        }
      }
    } catch {}
    return DEFAULT_REGIONS[0];
  });

  // database se live active regions fetch kar rahe hai
  const loadDbRegions = async () => {
    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/regions`);
      if (res.ok) {
        const dbRegs = await res.json();
        if (Array.isArray(dbRegs) && dbRegs.length > 0) {
          // sirf active regions ko filter karke list bana rahe hai
          const activeRegs = dbRegs
            .filter((r) => r.isActive !== false && r.name)
            .map((r) => ({
              id: r.id,
              name: r.name,
              state: r.state || "Uttar Pradesh",
              baseDeliveryCharge: districtFee(r),
              priceFactor: 1,
            }));

          if (activeRegs.length > 0) {
            setRegions(activeRegs);
            try {
              localStorage.setItem("buildcity_all_regions", JSON.stringify(activeRegs));
            } catch {}

            // agar local storage me pehle se koi region saved hai toh use update karte hai
            const savedRaw = localStorage.getItem(STORAGE_KEY);
            let savedSearch = "";
            if (savedRaw) {
              try {
                const parsed = JSON.parse(savedRaw);
                savedSearch = parsed?.id || parsed?.name || savedRaw;
              } catch {
                savedSearch = savedRaw;
              }
            }

            if (savedSearch) {
              const activeFound = activeRegs.find(
                (r) =>
                  r.id.toLowerCase() === savedSearch.toLowerCase() ||
                  r.name.toLowerCase().trim() === savedSearch.toLowerCase().trim()
              );
              if (activeFound) {
                setRegionState(activeFound);
                try {
                  localStorage.setItem(STORAGE_KEY, JSON.stringify(activeFound));
                } catch {}
              }
            }

            setRegionsKnown(true);
            // A district that has been switched off (or was never chosen) falls back to
            // one we do serve. This is not the customer's own choice, so it is not
            // recorded as one: the prompt can still ask once a second district opens.
            const current = savedSearch ? { id: savedSearch, name: savedSearch } : null;
            const fallback = pickServedRegion(activeRegs, current);
            if (fallback) {
              setRegionState(fallback);
              try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback));
              } catch {}
            }
          }
        }
      }
    } catch (err) {
      console.warn("Live DB Region fetch note:", err.message);
    } finally {
      setRegionsSettled(true);
    }
  };

  useEffect(() => {
    loadDbRegions();

    const handleUpdate = () => loadDbRegions();
    // dusre tab me region change ho tabhi sync karenge taaki faltu calls na ho
    const handleStorage = (e) => {
      if (e.key === STORAGE_KEY || e.key === "buildcity_admin_regions") loadDbRegions();
    };
    window.addEventListener("buildcity_regions_updated", handleUpdate);
    window.addEventListener("storage", handleStorage);

    // user ka preferred region database se sun rahe hai
    const handleUserPreferredRegion = (e) => {
      const detail = e.detail;
      if (detail && (detail.regionId || detail.regionName)) {
        setRegion(detail.regionId || detail.regionName);
      }
    };
    window.addEventListener("buildcity_user_preferred_region", handleUserPreferredRegion);

    return () => {
      window.removeEventListener("buildcity_regions_updated", handleUpdate);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("buildcity_user_preferred_region", handleUserPreferredRegion);
    };
  }, []);

  const setRegion = (regionIdOrObj) => {
    let found = null;
    if (typeof regionIdOrObj === "object" && regionIdOrObj !== null) {
      found = regionIdOrObj;
    } else {
      found = regions.find(
        (r) =>
          r.id === regionIdOrObj ||
          r.name.toLowerCase().trim() === (regionIdOrObj || "").toLowerCase().trim()
      );
    }
    if (found) {
      setRegionState(found);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(found));
        localStorage.setItem(LOCATION_CHOSEN_KEY, "true");
        setHasExplicitlySelectedLocation(true);
      } catch {}

      // agar user logged in hai toh uska preferred region db me update kar dete hai
      try {
        const token = localStorage.getItem("buildcity_token");
        if (token) {
          authFetch(`${API_BASE_URL}/api/v1/users/preferred-region`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ regionId: found.id, regionName: found.name }),
          }).catch(() => {});
        }
      } catch {}
    }
  };

  return (
    <RegionContext.Provider
      value={{
        region,
        setRegion,
        regions,
        // There is only something to choose when we serve more than one district.
        canChooseRegion: regionsSettled && regionsKnown && regions.length > 1,
        hasExplicitlySelectedLocation,
        isLocationModalOpen,
        setIsLocationModalOpen,
      }}
    >
      {children}
    </RegionContext.Provider>
  );
}

export function useRegion() {
  const ctx = useContext(RegionContext);
  if (!ctx) throw new Error("useRegion must be used inside RegionProvider");
  return ctx;
}