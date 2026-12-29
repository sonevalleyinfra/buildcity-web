import { authFetch } from "../config/authFetch";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useRef } from "react";
import { useRegion } from "./RegionContext";
import { useAuth } from "./AuthContext";
import { API_BASE_URL } from "../config/api";
import { cleanProductImage } from "../utils/productImage";
import { findSize, resolveTmt, round2 } from "../utils/steelPricing";
import { readPaintRates } from "../utils/paintPricing";
import { isPaintItem, samePaintFrom } from "../utils/paintCart";
import { finishCartLoad, keepUnsaved, mergeCarts } from "../utils/cartMerge";
import { generateProductPacks, isPackOnly } from "../utils/productPacks";
import { isTmtItem, makeTmtCartItem, priceCartItems, tmtLineId, withLivePrice } from "../utils/tmtCart";

const readCart = (key) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

// The lines the server may hold (id and quantity) are noted on this device, so a change made just before
// leaving the page isn't undone by the server's older cart.
const noteServerLines = (key, ...lists) => {
  try {
    localStorage.setItem(key, JSON.stringify(mergeCarts(...lists).map(({ id, qty }) => ({ id, qty }))));
  } catch {}
};

// Customer cart ka state, database sync aur district pricing ka context
const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { user } = useAuth();
  const { region } = useRegion();
  // key says whose cart this is, so one account's items are never saved under another's
  const [cart, setCart] = useState({ key: null, items: [] });
  const savedItems = cart.items;
  const setItems = useCallback((change) => {
    setCart((prev) => {
      const next = typeof change === "function" ? change(prev.items) : change;
      return next === prev.items ? prev : { ...prev, items: next };
    });
  }, []);
  // TMT lines are priced together on every change, because discount and delivery depend on total weight
  const { items, tmtVendors, looseShort } = useMemo(() => priceCartItems(savedItems), [savedItems]);
  const [lastAddedAt, setLastAddedAt] = useState(0);
  // Set while the server's cart is on its way. Until it arrives nothing is sent to the server, only saved on this device.
  const loadRef = useRef(null);
  const justLoadedRef = useRef(false);

  // Applied Coupon state persisted in localStorage
  const [appliedCoupon, setAppliedCoupon] = useState(() => {
    try {
      const saved = localStorage.getItem("buildcity_applied_coupon");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const applyCoupon = (coupon) => {
    setAppliedCoupon(coupon);
    try {
      if (coupon) {
        localStorage.setItem("buildcity_applied_coupon", JSON.stringify(coupon));
      } else {
        localStorage.removeItem("buildcity_applied_coupon");
      }
    } catch {}
  };

  // The admin may have changed the coupon since it was applied: the cart must show today's discount, or the order is refused
  const syncCoupon = (liveCoupons) => {
    const live = appliedCoupon && (liveCoupons || []).find((c) => c.code === appliedCoupon.code);
    if (!live) return;
    const next = { ...live, discountAmount: Number(live.discountAmount) || 0, minOrder: Number(live.minOrder) || 0 };
    if (next.discountAmount !== Number(appliedCoupon.discountAmount) || next.minOrder !== Number(appliedCoupon.minOrder)) applyCoupon(next);
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    try {
      localStorage.removeItem("buildcity_applied_coupon");
    } catch {}
  };

  // Logged in user ya guest ke liye alag localStorage key nikal rahe hain
  // Partner accounts (admin, dr, vendor) ka shopping cart nahi hota toh unhe skip kiya
  const isPartner = ["admin", "dr", "vendor"].includes(String(user?.role || "").toLowerCase());

  const cartStorageKey = user?.phone
    ? `buildcity_cart_${user.phone.replace(/\D/g, "")}`
    : user?.id
    ? `buildcity_cart_${user.id}`
    : "buildcity_cart_guest";

  const serverLinesKey = `${cartStorageKey}_server`;

  const isSignedIn = Boolean(user?.phone || user?.id);

  // Cart items load karna aur login hote hi guest cart aur database cart ko merge karna.
  // Depends on who is signed in, not on the user object: that is replaced after every profile refresh.
  useEffect(() => {
    if (isPartner) {
      setCart({ key: null, items: [] });
      return;
    }
    if (!isSignedIn) {
      // Bina login wale guest user ke liye local cart
      setCart({ key: cartStorageKey, items: readCart(cartStorageKey) });
      return;
    }

    // 1. Is device par saved cart (aur login se pehle ka guest cart) turant dikhao
    const shown = mergeCarts(readCart(cartStorageKey), readCart("buildcity_cart_guest"));
    const mayHave = readCart(serverLinesKey);
    setCart({ key: cartStorageKey, items: shown });
    try {
      localStorage.setItem(cartStorageKey, JSON.stringify(shown));
      localStorage.removeItem("buildcity_cart_guest");
    } catch {}

    // Anything shown may be on the server too: removing it before the answer must last, even if the page is left
    noteServerLines(serverLinesKey, mayHave, shown);

    // 2. Database se live cart lao jo dusre phone ya browser se add hua ho, aur is beech kiye gaye badlav rakho
    const load = {};
    loadRef.current = load;
    authFetch(`${API_BASE_URL}/api/v1/cart`)
      .then((r) => r.json())
      .catch(() => null)
      .then((res) => {
        if (loadRef.current !== load) return;
        loadRef.current = null;
        justLoadedRef.current = true;
        const server = keepUnsaved({ server: Array.isArray(res?.cartItems) ? res.cartItems : [], mayHave, mine: shown });
        setItems((current) => finishCartLoad({ server, shown, current }));
      });

    return () => {
      loadRef.current = null;
    };
  }, [cartStorageKey, serverLinesKey, isSignedIn, isPartner, setItems]);

  // Cart me badlav hone par localStorage aur database me background save karo
  useEffect(() => {
    if (cart.key !== cartStorageKey) return;
    const saving = JSON.stringify(cart.items);
    try {
      localStorage.setItem(cartStorageKey, saving);
    } catch {}

    if (!isSignedIn || loadRef.current || !localStorage.getItem("buildcity_token")) return;
    // Load ke baad merged cart turant save hota hai, baaki badlav debounce ke sath
    const delay = justLoadedRef.current ? 0 : 1200;
    justLoadedRef.current = false;
    const timer = setTimeout(() => {
      noteServerLines(serverLinesKey, readCart(serverLinesKey), cart.items);
      authFetch(`${API_BASE_URL}/api/v1/cart`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: cart.items }),
      }).then(r => r.json()).then(data => {
        // Confirmed, and nothing has changed since: the server holds exactly this
        if (data?.success && localStorage.getItem(cartStorageKey) === saving) noteServerLines(serverLinesKey, cart.items);
        if (data && data.invalidSession) {
          // Purana ya invalid token mile toh safai karo
          localStorage.removeItem("buildcity_token");
          localStorage.removeItem("buildcity_user");
        }
      }).catch(() => {});
    }, delay);
    return () => clearTimeout(timer);
  }, [cart, cartStorageKey, serverLinesKey, isSignedIn]);

  // Cart me product add karne ka function - district factor ke hisab se price lagao
  const addItem = (product, qty = 1) => {
    setLastAddedAt(Date.now());
    setItems((prev) => {
      const existing = prev.find((i) => i.id === product.id);
      const base = product.basePrice || product.price;
      const currentRegId = region?.id || "varanasi";
      const currentRegName = region?.name || "Varanasi";

      if (existing) {
        return prev.map((i) =>
          i.id === product.id
            ? { ...i, qty: i.qty + qty, addedRegionId: currentRegId, addedRegionName: currentRegName }
            : i
        );
      }
      return [
        ...prev,
        {
          ...product,
          basePrice: base,
          price: base,
          qty,
          addedRegionId: currentRegId,
          addedRegionName: currentRegName,
        },
      ];
    });
  };

  // TMT: one cart line per thickness, qty in kg or bars. Adding the same thickness again adds to its line.
  const addTmt = (product, mm, qty) => {
    setLastAddedAt(Date.now());
    const place = { addedRegionId: region?.id || "varanasi", addedRegionName: region?.name || "Varanasi" };
    setItems((prev) => {
      const id = tmtLineId(product.id, mm);
      const existing = prev.find((i) => i.id === id);
      const line = { ...makeTmtCartItem(product, mm, (existing ? Number(existing.qty) || 0 : 0) + qty), ...place };
      return existing ? prev.map((i) => (i.id === id ? line : i)) : [...prev, line];
    });
  };

  // Keep every line at the shop's price today, so checkout never charges more than the cart shows
  const syncPrices = useCallback((products) => {
    setItems((prev) => {
      const next = prev.map((i) => withLivePrice(i, products));
      return next.some((i, n) => i !== prev[n]) ? next : prev;
    });
  }, [setItems]);

  const removeItem = (id) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    // Aakhri item hatne par cart khali ho jata hai, toh laga hua coupon bhi reset karo
    if (items.every((i) => i.id === id)) {
      removeCoupon();
    }
  };

  const updateQty = (id, qty) => {
    if (qty < 1) return;
    setItems((prev) => {
      const cur = prev.find((i) => i.id === id);
      if (cur && qty > cur.qty) {
        setLastAddedAt(Date.now());
      }
      return prev.map((i) => (i.id === id ? { ...i, qty } : i));
    });
  };

  const buyNow = (product, quantity = 1) => {
    const isCustomPack = Boolean(product.packLabel && product.packQty > 1);
    const resolvedImg = product.img || (Array.isArray(product.images) && product.images.length > 0 ? product.images[0] : null) || product.image || product.imageUrl || cleanProductImage(product);
    return {
      id: isCustomPack ? `${product.id}-pack-${product.packQty}` : product.id,
      productId: product.productId || product.id,
      name: isCustomPack ? `${product.name} (${product.packLabel})` : product.name,
      brand: product.brand || "",
      img: resolvedImg,
      image: resolvedImg,
      imageUrl: product.imageUrl || resolvedImg,
      images: Array.isArray(product.images) && product.images.length > 0 ? product.images : [resolvedImg],
      category: product.category || product.categoryName || "",
      categoryName: product.categoryName || product.category || "",
      price: Number(product.price) || 0,
      basePrice: Number(product.basePrice || product.price) || 0,
      mrp: Number(product.mrp || product.price) || 0,
      packLabel: product.packLabel || null,
      packQty: product.packQty || 1,
      unit: product.unit || "unit",
      vendorId: product.vendorId || "",
      vendorName: product.vendorName || "District Vendor",
      qty: Math.max(1, Number(quantity) || 1),
      addedRegionId: region?.id || null,
      addedRegionName: region?.name || null,
    };
  };

  const clearCart = () => {
    loadRef.current = null; // a cart still loading must not refill the one just emptied
    setItems([]);
    removeCoupon();
    try {
      localStorage.removeItem("buildcity_cart_guest");
      localStorage.removeItem("buildcity_cart");
      if (cartStorageKey) {
        localStorage.setItem(cartStorageKey, JSON.stringify([]));
      }
    } catch {}

    if (user?.phone || user?.id) {
      try {
        authFetch(`${API_BASE_URL}/api/v1/cart`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: [] }),
        }).catch(() => {});
      } catch {}
    }
    window.dispatchEvent(new CustomEvent("buildcity_cart_cleared"));
  };

  // Check karo ki customer ka active district cart ke district se alag toh nahi hai
  const firstItemWithRegion = items.find((i) => i.addedRegionId);
  const cartRegionId = firstItemWithRegion?.addedRegionId;
  const cartRegionName = firstItemWithRegion?.addedRegionName || "Varanasi";
  const currentRegionName = region?.name || "Varanasi";

  const hasRegionMismatch =
    items.length > 0 &&
    Boolean(cartRegionId) &&
    Boolean(region?.id) &&
    cartRegionId.toLowerCase() !== region.id.toLowerCase();

  // Cart ke sare items ko naye district ke live prices ke sath update karo
  const updateCartToCurrentRegion = async (passedListings = [], targetRegion = null) => {
    const activeRegion = targetRegion || region;
    if (!activeRegion) return { updatedCount: 0, removedItems: [] };

    let listings = passedListings;
    try {
      const syncRes = await authFetch(`${API_BASE_URL}/api/v1/cloud-sync`).then((r) => r.json()).catch(() => null);
      if (syncRes && Array.isArray(syncRes.listings) && syncRes.listings.length > 0) {
        listings = syncRes.listings;
      }
    } catch (err) {
      console.warn("Fetch live cloud sync listings note:", err.message);
    }

    const removedItems = [];
    const updatedItems = [];

    savedItems.forEach((i) => {
      // Naye district ke approved vendor ka matching product dhundo
      const matchingListing = Array.isArray(listings)
        ? listings.find((l) => {
            const isApproved = (l.approvalStatus || "APPROVED") === "APPROVED";
            const matchProduct =
              (l.masterProductId && i.masterProductId && l.masterProductId === i.masterProductId) ||
              (l.id && i.id && l.id === i.id) ||
              (l.name && i.name && l.name.toLowerCase().trim() === String(i.baseName || i.name).toLowerCase().trim());

            const listingRegionName = l.vendor?.region?.name || l.regionName || "";
            const listingRegionId = l.vendor?.region?.id || l.regionId || "";

            const matchesRegion =
              (listingRegionId && activeRegion.id && listingRegionId.toLowerCase() === activeRegion.id.toLowerCase()) ||
              (listingRegionName && activeRegion.name && listingRegionName.toLowerCase().trim() === activeRegion.name.toLowerCase().trim());

            return isApproved && matchProduct && matchesRegion;
          })
        : null;

      if (matchingListing && isTmtItem(i)) {
        // Same thickness from the new district's vendor, at that vendor's rates
        const l = matchingListing;
        const tmt = l.tmt || resolveTmt(l.masterProduct?.customPacks || { sizeRates: i.tmt }, l.customPacks);
        if (findSize(tmt, i.sizeMm)) {
          updatedItems.push({
            ...i,
            id: tmtLineId(l.id, i.sizeMm),
            productId: l.id,
            tmt,
            vendorId: l.vendorId || i.vendorId,
            vendorName: l.vendor?.shopName || l.vendorName || i.vendorName,
            addedRegionId: activeRegion.id,
            addedRegionName: activeRegion.name,
          });
        } else {
          removedItems.push(i.name);
        }
      } else if (matchingListing && (isPaintItem(i) || readPaintRates(matchingListing.customPacks) || matchingListing.paint)) {
        // The same tin in the same colour from the new district's vendor, at that vendor's price
        const l = matchingListing;
        const line = isPaintItem(i)
          ? samePaintFrom({
              ...l,
              paint: l.paint || readPaintRates(l.customPacks),
              colorantRates: l.colorantRates || l.vendor?.colorantRates,
              vendorName: l.vendor?.shopName || l.vendorName || i.vendorName,
            }, i)
          : null;
        if (line) {
          updatedItems.push({
            ...i,
            ...line,
            img: i.img,
            addedRegionId: activeRegion.id,
            addedRegionName: activeRegion.name,
          });
        } else {
          removedItems.push(i.name);
        }
      } else if (matchingListing && Number(i.packQty) > 1) {
        // The same pack from the new district's vendor, at that vendor's pack price
        const l = matchingListing;
        const pack = generateProductPacks(l).find((p) => p.qty === Number(i.packQty));
        if (pack) {
          updatedItems.push({
            ...i,
            id: `${l.id}-pack-${pack.qty}`,
            productId: l.id,
            name: `${i.baseName || l.name} (${pack.label})`,
            packLabel: pack.label,
            price: pack.price,
            basePrice: pack.price,
            mrp: pack.mrp,
            vendorId: l.vendorId || i.vendorId,
            vendorName: l.vendor?.shopName || l.vendorName || i.vendorName,
            addedRegionId: activeRegion.id,
            addedRegionName: activeRegion.name,
          });
        } else {
          removedItems.push(i.name);
        }
      } else if (matchingListing && isPackOnly(matchingListing)) {
        // A single bag, where the new vendor sells only packs
        removedItems.push(i.name);
      } else if (matchingListing) {
        const newPrice = Number(matchingListing.price) || i.price;
        updatedItems.push({
          ...i,
          price: newPrice,
          vendorId: matchingListing.vendorId || i.vendorId,
          vendorName: matchingListing.vendor?.shopName || matchingListing.vendorName || i.vendorName,
          addedRegionId: activeRegion.id,
          addedRegionName: activeRegion.name,
        });
      } else {
        removedItems.push(i.name || i.title || "Product");
      }
    });

    // Items that arrived while the new district's prices were loading stay in the cart
    const handled = new Set(savedItems.map((i) => i.id));
    setItems((prev) => [...updatedItems, ...prev.filter((i) => !handled.has(i.id) && !updatedItems.some((u) => u.id === i.id))]);
    return {
      updatedCount: updatedItems.length,
      removedItems,
    };
  };

  // 700 kg of one thickness is one item, not 700
  const count = items.reduce((sum, item) => sum + (isTmtItem(item) ? 1 : Number(item.qty) || 1), 0);
  const total = round2(items.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.qty) || 1), 0));
  const subtotal = total;
  const mrpTotal = round2(items.reduce((sum, item) => {
    const itemPrice = Number(item.price) || 0;
    const itemMrp = Number(item.mrp) > itemPrice ? Number(item.mrp) : itemPrice;
    return sum + itemMrp * (Number(item.qty) || 1);
  }, 0));

  return (
    <CartContext.Provider
      value={{
        items,
        cartReady: isPartner || cart.key === cartStorageKey,
        tmtVendors,
        looseShort,
        addItem,
        addTmt,
        syncPrices,
        buyNow,
        removeItem,
        updateQty,
        clearCart,
        count,
        total,
        lastAddedAt,
        subtotal,
        mrpTotal,
        cartRegionId,
        cartRegionName,
        currentRegionName,
        hasRegionMismatch,
        updateCartToCurrentRegion,
        appliedCoupon,
        applyCoupon,
        syncCoupon,
        removeCoupon,
        couponDiscount: appliedCoupon ? Number(appliedCoupon.discountAmount || 0) : 0,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}