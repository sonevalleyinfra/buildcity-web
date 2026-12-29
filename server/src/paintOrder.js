// One paint line of an order (docs/rules.md section 8): which tin, which colour, what it costs and what it takes from
// the stock. The server works all of it out itself; the customer's price only has to agree.
const { isTintablePaint, nameInColour, readColorantRates, tintedTinPrice } = require("./colorantRates");
const { findTin, parseTinMl, readPaintRates, tinLitres, tinName } = require("./paintPricing");
const { chosenShade } = require("./paintShades");

const refuse = (error, status = 400) => ({ error, status });

/**
 * listing: the shop's product, with its vendor. item: what the customer sent. isPack: the line is for packs of units.
 * null: neither tins nor a colour, so it is ordered like any other product. { error, status }: refuse the order.
 * Otherwise { name, price, stock, sizeMl }: stock in litres, or in tins for a paint with one price (then without sizeMl).
 */
function paintLine(listing, item, isPack = false) {
  const paint = readPaintRates(listing.customPacks);
  if (!paint && !item.sizeMl && !item.colorCode) return null;
  if (!paint && item.sizeMl) return refuse(`${listing.name} is no longer sold by tin size. Please remove it from your cart and add it again.`);
  if (paint && !item.sizeMl) return refuse(`Please open ${listing.name} and choose a tin size before ordering.`);

  // Without tin prices the listing's own price is for the tin in its unit
  const tin = paint ? findTin(paint, item.sizeMl) : { ml: parseTinMl(listing.unit), price: Number(listing.price) };
  if (!tin) return refuse(`${listing.name}: that tin size is not available right now. Please remove it from your cart and choose another size.`);

  let name = paint ? tinName(listing.name, tin.ml) : listing.name;
  let price = tin.price;
  if (item.colorCode) {
    const shade = chosenShade(item.colorCode, item.colorTier);
    const rates = isTintablePaint(listing) ? readColorantRates(listing.vendor?.colorantRates) : null;
    if (!shade || !rates || !tin.ml || !(tin.price > 0) || isPack) {
      return refuse(`${listing.name} can't be ordered in this colour right now. Please remove it from your cart and add it again.`);
    }
    name = nameInColour(name, shade);
    price = tintedTinPrice(tin.price, tin.ml, shade.tier, rates);
  }
  if (item.price !== undefined && Math.abs(Number(item.price) - price) > 0.005) {
    return refuse(`${name} now costs ₹${price.toLocaleString("en-IN")}. Please check the new price in your cart and order again.`, 409);
  }
  const quantity = Number(item.quantity);
  return { name, price, stock: paint ? tinLitres(tin.ml, quantity) : quantity, ...(paint ? { sizeMl: tin.ml } : {}) };
}

module.exports = { paintLine };
