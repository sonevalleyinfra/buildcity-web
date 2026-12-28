// What a TMT or sand line costs next to what the cart already holds from the same shop. Display only.
import { isTmtItem, priceCartItems } from "./tmtCart.js";
import { isLoose, round2 } from "./steelPricing.js";

/**
 * The bulk discount and the delivery charge go by everything one shop delivers together (docs/rules.md 6.2, 6.3, 7.4, 7.5).
 * { rate, pct, goods, nextStep, listingKg, delivery: { charge, kg, next }, cartKg }; kg is CFT for sand and gitti.
 * cartKg is what the cart already holds for the same trip: 0 means the line is on its own.
 */
export function costWithCart(line, items) {
  const loose = isLoose(line.tmt);
  const sameTrip = items.filter((i) => isTmtItem(i) && isLoose(i.tmt) === loose && i.vendorId === line.vendorId);
  const { items: priced, tmtVendors: [delivery] } = priceCartItems([...sameTrip, { ...line, id: "this line" }]);
  const mine = priced.at(-1);
  return {
    rate: mine.price,
    pct: mine.pct,
    goods: round2(mine.price * line.qty),
    nextStep: mine.nextStep,
    listingKg: mine.listingKg,
    delivery,
    cartKg: round2(delivery.kg - mine.kg),
  };
}
