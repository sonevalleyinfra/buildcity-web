import { useCart } from "../context/CartContext";
import useTmtMinimum from "./mart/useTmtMinimum";
import { isAvailable } from "../utils/availability";
import { cardFacts } from "../utils/cardFacts";
import { tinsInCart, usesTinPicker } from "../utils/paintCart";
import { cleanProductImage } from "../utils/productImage";
import { isPackOnly } from "../utils/productPacks";
import { isLoose } from "../utils/steelPricing";

// What has to be chosen on the product page before the product can go into the cart: `short` for a button, `label` for an icon
function choiceOf(product, facts) {
  const { name, tmt } = product;
  if (isLoose(tmt)) return facts.oneRate ? { short: "Choose quantity", label: `Choose a quantity of ${name}` } : { short: "Choose size", label: `Choose a size of ${name}` };
  if (tmt) return { short: "Choose size", label: `Choose a thickness of ${name}` };
  return isPackOnly(product) ? { short: "Select quantity", label: `Select a quantity of ${name}` } : null;
}

/**
 * What a product card says and does, whatever it looks like: its facts (utils/cardFacts.js) and the way into the cart.
 * choice: see above, null when it can be added at once. byTin: the tin is chosen in TinSheet. qty: how much of it is in the cart.
 */
export default function useProductCard(product) {
  const { items, addItem, updateQty, removeItem } = useCart();
  const tmtMinKg = useTmtMinimum();
  const { id } = product;
  const facts = cardFacts(product, { tmtMinKg });
  const byTin = usesTinPicker(product);
  const qty = byTin ? tinsInCart(items, id) : items.find((i) => i.id === id)?.qty || 0;

  const add = () =>
    addItem(
      {
        id,
        name: product.name,
        price: facts.price,
        mrp: facts.mrp || undefined, // so the cart summary shows the same MRP discount as the item row
        brand: product.brand,
        img: cleanProductImage(product),
        vendorId: product.vendorId,
        vendorName: product.vendorName || "District Vendor",
        unit: product.unit,
        isVendorSuspended: false,
      },
      1
    );

  return {
    available: isAvailable(product),
    facts,
    choice: choiceOf(product, facts),
    byTin,
    qty,
    add,
    more: () => updateQty(id, qty + 1),
    less: () => (qty <= 1 ? removeItem(id) : updateQty(id, qty - 1)),
  };
}
