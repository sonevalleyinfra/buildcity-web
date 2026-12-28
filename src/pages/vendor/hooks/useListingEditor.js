import { useState } from "react";
import { listingChanges } from "../../../utils/listingChanges";
import { withMrp, withDiscount, withPrice, discountFor } from "../utils/pricing";
import { getDefaultPacksForProduct, getDefaultMmRates, STEEL_DIAMETERS } from "../../../utils/productPacks";
import { checkTmtDraft, makeTmtDraft } from "../../../components/tmt/tmtDraft";
import { checkPaintDraft, paintDraftForListing } from "../../../components/paint/paintDraft";

/** "Edit listing" sheet: the listing being edited, MRP ⇄ discount ⇄ price sync, stock, and save. */
export default function useListingEditor({ updateVendorProductListing, saveTmtListing, showAlert }) {
  const [editingProduct, setEditingProduct] = useState(null);
  // The form as it was opened, to tell what the vendor changed
  const [opened, setOpened] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const open = (p) => {
    if (p.tmt) {
      const draft = { ...p, tmtDraft: makeTmtDraft(p.tmt, p.stockQty) };
      setOpened(draft);
      setEditingProduct(draft);
      return;
    }
    const paintDraft = paintDraftForListing(p);
    if (paintDraft) {
      const draft = { ...p, paintDraft };
      setOpened(draft);
      setEditingProduct(draft);
      return;
    }
    const price = Number(p.price) || 100;
    const mrp = Number(p.mrp || p.masterProduct?.mrp || p.masterProduct?.suggestedPrice || Math.round(price * 1.2));
    let customPacks = p.customPacks || p.custom_packs || null;
    if (typeof customPacks === "string") {
      try {
        customPacks = JSON.parse(customPacks);
      } catch {}
    }
    let isBulkOn = p.bulkEnabled !== undefined ? Boolean(p.bulkEnabled) : false;
    let isMmOn = p.mmPricingEnabled !== undefined
      ? Boolean(p.mmPricingEnabled)
      : (p.diameterPricingEnabled !== undefined ? Boolean(p.diameterPricingEnabled) : false);

    let validCustomPacks = null;
    let rawMmRates = null;
    if (customPacks && typeof customPacks === "object" && !Array.isArray(customPacks)) {
      if (customPacks.bulkEnabled !== undefined) isBulkOn = Boolean(customPacks.bulkEnabled);
      if (customPacks.mmPricingEnabled !== undefined) isMmOn = Boolean(customPacks.mmPricingEnabled);
      if (customPacks.mmRates) rawMmRates = customPacks.mmRates;
      if (Array.isArray(customPacks.packs)) {
        validCustomPacks = customPacks.packs.filter((pk) => Number(pk.qty) > 1);
      }
    } else if (Array.isArray(customPacks) && customPacks.length > 0) {
      validCustomPacks = customPacks.filter((pk) => Number(pk.qty) > 1);
      if (p.bulkEnabled !== undefined) {
        isBulkOn = Boolean(p.bulkEnabled);
      } else {
        isBulkOn = Boolean(validCustomPacks && validCustomPacks.length > 0);
      }
    }

    if (!rawMmRates && p.mmRates) {
      rawMmRates = p.mmRates;
    }

    const defaultMm = getDefaultMmRates(price, mrp, "10mm");
    const mergedMmRates = {};
    for (const dia of STEEL_DIAMETERS) {
      mergedMmRates[dia] = {
        active: rawMmRates?.[dia]?.active !== undefined ? Boolean(rawMmRates[dia].active) : true,
        price: (rawMmRates?.[dia]?.price !== undefined && rawMmRates[dia].price !== "") ? rawMmRates[dia].price : defaultMm[dia].price,
        mrp: (rawMmRates?.[dia]?.mrp !== undefined && rawMmRates[dia].mrp !== "") ? rawMmRates[dia].mrp : defaultMm[dia].mrp,
      };
    }

    const draft = {
      ...p,
      mrp,
      price,
      discountPct: mrp > price ? discountFor(mrp, price) : 0,
      stockQty: p.stockQty !== undefined ? p.stockQty : 100,
      customPacks: validCustomPacks,
      bulkEnabled: isBulkOn,
      mmPricingEnabled: isMmOn,
      mmRates: mergedMmRates,
    };
    setOpened(draft);
    setEditingProduct(draft);
  };

  // TMT rates are what customers get charged, so the sheet stays open until the server has saved them
  const saveTmt = async (e) => {
    e.preventDefault();
    if (!editingProduct?.tmtDraft || isSaving) return;
    const { value, error } = checkTmtDraft(editingProduct.tmtDraft);
    if (error) {
      showAlert({ title: "Check your rates", message: error, type: "warning" });
      return;
    }
    // Stock goes along only when it was changed, so sales made since the form opened still count
    const typedStock = String(opened.tmtDraft.stockQty);
    const stockQty = typedStock !== "" && Number(typedStock) === value.stockQty ? undefined : value.stockQty;
    await send(() => saveTmtListing(editingProduct.id, { sizeRates: value.sizeRates, stockQty }), "Rates saved", "Customers now see your new rates.");
  };

  const savePaint = async (e) => {
    e.preventDefault();
    if (!editingProduct?.paintDraft || isSaving) return;
    const { value, error } = checkPaintDraft(editingProduct.paintDraft);
    if (error) return showAlert({ title: "Check your prices", message: error, type: "warning" });
    // Stock goes along only when it was changed, or when it is counted in litres for the first time
    const { isFirstTime, stockQty: openedStock } = opened.paintDraft;
    const stockQty = !isFirstTime && Number(openedStock) === value.stockQty ? undefined : value.stockQty;
    await send(() => saveTmtListing(editingProduct.id, { paintRates: value.paintRates, stockQty }), "Prices saved", "Customers now see your price for each tin.");
  };

  // The sheet stays open, with everything typed, until the server has saved it
  const send = async (request, title, liveMessage) => {
    setIsSaving(true);
    try {
      const saved = await request();
      setEditingProduct(null);
      const message =
        saved.approvalStatus !== "APPROVED" ? "Your district team will review it before customers see it."
        : saved.isActive === false ? "Customers will see it once you enable this product."
        : liveMessage;
      showAlert({ title: saved.approvalStatus !== "APPROVED" ? "Sent for review" : title, message, type: "success", buttonText: "Done" });
    } catch (err) {
      showAlert({ title: "Not saved", message: err.message || "Please try again.", type: "warning" });
    } finally {
      setIsSaving(false);
    }
  };

  const save = async (e) => {
    e.preventDefault();
    if (!editingProduct || isSaving) return;
    const { changes, error } = listingChanges(opened, editingProduct);
    if (error) return showAlert({ title: "Check the listing", message: error, type: "warning" });
    if (Object.keys(changes).length === 0) return setEditingProduct(null);
    await send(() => updateVendorProductListing(editingProduct.id, changes), "Listing updated", "Customers now see your changes.");
  };

  return {
    editingProduct,
    open,
    close: () => setEditingProduct(null),
    save,
    saveTmt,
    savePaint,
    isSaving,
    onPaintChange: (paintDraft) => setEditingProduct((p) => (p ? { ...p, paintDraft } : p)),
    onTmtChange: (tmtDraft) => setEditingProduct((p) => (p ? { ...p, tmtDraft } : p)),
    onMrpChange: (v) => {
      const cleaned = typeof v === "string" ? v.replace(/^0+(?=\d)/, "") : v;
      setEditingProduct((p) => {
        const updated = withMrp(p, cleaned);
        if (Array.isArray(updated.customPacks) && updated.customPacks.length > 0) {
          const newUnitMrp = Number(updated.mrp) || Math.round((Number(updated.price) || 0) * 1.2);
          updated.customPacks = updated.customPacks.map((cp) => ({
            ...cp,
            mrp: Math.round(newUnitMrp * (Number(cp.qty) || 1)),
          }));
        }
        return updated;
      });
    },
    onDiscountChange: (v) => {
      const cleaned = typeof v === "string" ? v.replace(/^0+(?=\d)/, "") : v;
      setEditingProduct((p) => withDiscount(p, cleaned));
    },
    onPriceChange: (v) => {
      const cleaned = typeof v === "string" ? v.replace(/^0+(?=\d)/, "") : v;
      setEditingProduct((p) => {
        const updated = withPrice(p, cleaned);
        if (Array.isArray(updated.customPacks) && updated.customPacks.length > 0) {
          const newPrice = Number(updated.price) || 0;
          updated.customPacks = updated.customPacks.map((cp) => {
            if (cp.qty === 1) {
              return { ...cp, price: newPrice };
            }
            return cp;
          });
        }
        return updated;
      });
    },
    onStockChange: (v) => {
      const cleaned = typeof v === "string" ? v.replace(/^0+(?=\d)/, "") : v;
      setEditingProduct((p) => ({ ...p, stockQty: cleaned }));
    },
    onCustomPacksChange: (packs) => setEditingProduct((p) => ({ ...p, customPacks: packs })),
    onBulkChange: (val) => setEditingProduct((p) => ({ ...p, bulkEnabled: Boolean(val) })),
    onMmPricingChange: (val) => setEditingProduct((p) => ({ ...p, mmPricingEnabled: Boolean(val) })),
    onMmRateChange: (dia, field, val) => {
      setEditingProduct((p) => {
        if (!p) return p;
        const currentDia = p.mmRates?.[dia] || { active: true, price: 0, mrp: 0 };
        let updatedVal = val;
        if (field === "active") {
          updatedVal = Boolean(val);
        } else if (typeof val === "string") {
          updatedVal = val.replace(/^0+(?=\d)/, "");
        }
        return {
          ...p,
          mmRates: {
            ...p.mmRates,
            [dia]: {
              ...currentDia,
              [field]: updatedVal,
            },
          },
        };
      });
    },
    onAddCustomPack: () => {
      setEditingProduct((p) => {
        if (!p) return p;
        const currentPacks = Array.isArray(p.customPacks) ? [...p.customPacks] : getDefaultPacksForProduct(p);
        const lastQty = currentPacks.length > 0 ? Number(currentPacks[currentPacks.length - 1].qty) || 5 : 5;
        const newQty = lastQty >= 50 ? lastQty + 25 : lastQty * 2;
        const unitPrice = Number(p.price) || 100;
        const unitMrp = Number(p.mrp) || Math.round(unitPrice * 1.2);
        const suggestedPackPrice = Math.round(unitPrice * newQty * 0.95);
        const newPack = {
          label: `${p.unit || "Unit"}, Pack of ${newQty}`,
          qty: newQty,
          price: suggestedPackPrice,
          mrp: Math.round(unitMrp * newQty),
          stock: 20,
        };
        return {
          ...p,
          customPacks: [...currentPacks, newPack],
        };
      });
    },
    onRemoveCustomPack: (indexToRemove) => {
      setEditingProduct((p) => {
        if (!p) return p;
        const currentPacks = Array.isArray(p.customPacks) ? [...p.customPacks] : getDefaultPacksForProduct(p);
        const filtered = currentPacks.filter((_, idx) => idx !== indexToRemove);
        return {
          ...p,
          customPacks: filtered,
        };
      });
    },
    onPackFieldChange: (index, field, val) => {
      setEditingProduct((p) => {
        if (!p) return p;
        const currentPacks = Array.isArray(p.customPacks) ? [...p.customPacks] : getDefaultPacksForProduct(p);
        const unitMrp = Number(p.mrp) || Math.round((Number(p.price) || 100) * 1.2);
        const next = currentPacks.map((pk, idx) => {
          if (idx !== index) return pk;
          const updated = { ...pk };
          if (field === "qty") {
            const cleaned = typeof val === "string" ? val.replace(/[^\d]/g, "") : val;
            updated.qty = cleaned;
            const numeric = Number(cleaned) || 1;
            updated.mrp = Math.round(unitMrp * numeric);
          } else if (field === "price" || field === "stock") {
            updated[field] = typeof val === "string" ? val.replace(/^0+(?=\d)/, "") : val;
          } else {
            updated[field] = val;
          }
          return updated;
        });
        return {
          ...p,
          customPacks: next,
        };
      });
    },
  };
}
