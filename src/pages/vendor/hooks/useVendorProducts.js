import { useMemo, useState } from "react";
import { isDisabled, liveFirst } from "../utils/listingState";
import toFix from "../utils/toFix";

const HIDE_DISABLED_KEY = "buildcity_vendor_hide_disabled";

/**
 * The shop's own listings and what the Products tab shows of them. problems: Map of listing id to what is to be put right
 * (toFix). filter: "ALL", "FIX" or the name of a category.
 */
export default function useVendorProducts({ products, masters, vendorId, vendor, user }) {
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [hideDisabled, setHideDisabledState] = useState(() => {
    try {
      return localStorage.getItem(HIDE_DISABLED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const setHideDisabled = (hide) => {
    setHideDisabledState(hide);
    try {
      localStorage.setItem(HIDE_DISABLED_KEY, hide ? "1" : "0");
    } catch {}
  };

  const vendorProducts = useMemo(() => {
    // By id only: "Sharma Traders" must not list the products of "New Sharma Traders"
    const ids = [vendorId, vendor.id, user?.id].filter(Boolean);
    return liveFirst(products.filter((p) => ids.includes(p.vendorId || p.vendor?.id)));
  }, [products, vendorId, vendor.id, user?.id]);

  const problems = useMemo(() => {
    const masterOf = new Map(masters.map((m) => [m.id, m]));
    return new Map(vendorProducts.map((p) => [p.id, toFix(p, masterOf.get(p.masterProductId))]).filter(([, problem]) => problem));
  }, [vendorProducts, masters]);

  const counts = new Map();
  vendorProducts.forEach((p) => counts.set(p.categoryName || "Other", (counts.get(p.categoryName || "Other") || 0) + 1));
  const categories = [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);

  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = vendorProducts.filter((p) => {
    if (filter === "FIX" ? !problems.has(p.id) : filter !== "ALL" && (p.categoryName || "Other") !== filter) return false;
    const text = [p.name, p.brand, p.categoryName, p.grade].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const shown = hideDisabled ? matching.filter((p) => !isDisabled(p)) : matching;

  return { vendorProducts, problems, categories, shown, hiddenCount: matching.length - shown.length, hideDisabled, setHideDisabled, filter, setFilter, search, setSearch };
}
