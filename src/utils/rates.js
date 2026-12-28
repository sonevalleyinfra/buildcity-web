// "Today's rates": for each main material, the lowest price a customer in this district can order at right now.
// Display only. The price of an order is always worked out by the server.
import { HINDI } from "../data/hindiWords.js";
import { isAvailable } from "./availability.js";
import { martProducts } from "./categoryMarts.js";
import { isBuildingCement, looseKind } from "./materialKinds.js";
import { countLabel, rupees } from "./priceDisplay.js";
import { cheapestPack, isPackOnly, packRateOf } from "./productPacks.js";
import { maxTins, parseTinMl, sellableTins, tinLabel } from "./paintPricing.js";
import { findSize, isLoose, lowestSize, round2, sellableSizes, sizeText } from "./steelPricing.js";

// The lowest rate for one product and the least one has to buy to get it: { rate, min }, or null when it is sold in another unit
function cementOffer(product) {
  if (!isBuildingCement(product)) return null;
  if (!isPackOnly(product)) return { rate: Number(product.price), min: null };
  const best = cheapestPack(product);
  return { rate: packRateOf(best).price, min: countLabel(best.qty, "bag") };
}

function tmtOffer(product, { tmtMinKg }) {
  if (!product.tmt || isLoose(product.tmt)) return null;
  const perKg = sellableSizes(product.tmt).map((s) => (product.tmt.sellBy === "PIECE" ? round2(s.rate / s.kgPerBar) : s.rate));
  return perKg.length > 0 ? { rate: Math.min(...perKg), min: tmtMinKg > 0 ? `${rupees(tmtMinKg)} kg` : null } : null;
}

const looseOffer = (kind) => (product) => {
  const size = isLoose(product.tmt) ? lowestSize(product.tmt) : null;
  if (!size || looseKind(product) !== kind) return null;
  return { rate: size.rate, min: `${rupees(product.tmt.minQty)} CFT`, size: sizeText(product.tmt.sellBy, size.mm) || null };
};

function paintOffer(product) {
  // A paint with tin prices counts its stock in litres: only tins there is enough for
  const inStock = (tin) => maxTins(tin.ml, product.stockQty ?? Infinity) > 0;
  const tins = product.paint ? sellableTins(product.paint).filter(inStock) : [{ ml: parseTinMl(product.unit), price: Number(product.price) }];
  const [best] = tins
    .filter((t) => t.ml > 0 && t.price > 0)
    .map((t) => ({ rate: round2((t.price * 1000) / t.ml), ml: t.ml }))
    .sort((a, b) => a.rate - b.rate || a.ml - b.ml);
  return best ? { rate: best.rate, min: `${tinLabel(best.ml)} tin` } : null;
}

// mart: the category it is listed in (utils/categoryMarts.js). to: where a tap on it leads.
// alone: that page shows nothing else, so the number of products on the board is the page's own.
const MATERIALS = [
  { key: "cement", name: "Cement", hindi: HINDI.cement, mart: "cement", unit: "bag", unitName: "50 kg bag", to: "/mart/cement", alone: true, offer: cementOffer },
  { key: "tmt", name: "TMT bars", hindi: HINDI.tmt, mart: "steel", unit: "kg", unitName: "kg", to: "/mart/steel", offer: tmtOffer },
  { key: "sand", name: "Sand", hindi: HINDI.sand, mart: "sand", unit: "CFT", unitName: "CFT", to: "/mart/sand", offer: looseOffer("sand") },
  { key: "gitti", name: "Gitti", hindi: HINDI.gitti, mart: "sand", unit: "CFT", unitName: "CFT", to: "/mart/sand", offer: looseOffer("gitti") },
  { key: "paint", name: "Paint", hindi: HINDI.paint, mart: "paints", unit: "litre", unitName: "litre", to: "/mart/paints", alone: true, offer: paintOffer },
];

/**
 * The board: [{ key, name, hindi, unit, unitName, to, rate, min, count, product }], only materials on sale here.
 * product is the one with the lowest rate. tmtMart is the TMT mart's settings: while it is on, an order needs its minimum.
 */
export function todaysRates(products, region, tmtMart = null) {
  const options = { tmtMinKg: tmtMart?.isActive ? tmtMart.minQty : 0 };
  return MATERIALS.flatMap(({ offer, mart, alone, ...material }) => {
    const listed = martProducts(products, region, mart);
    const offers = listed
      .filter(isAvailable)
      .map((product) => ({ product, ...offer(product, options) }))
      .filter((o) => o.rate > 0);
    if (offers.length === 0) return [];
    const best = offers.reduce((low, o) => (o.rate < low.rate ? o : low));
    // TMT Mart shows every brand side by side, so it is the better place to land while it is open
    const to = material.key === "tmt" && options.tmtMinKg > 0 ? "/mart/tmt" : withSub(material, best.product, offers);
    return [{ ...material, to, count: alone ? listed.length : offers.length, ...best }];
  });
}

// Sand and gitti open their shared mart with the right half showing, when the catalogue tells the two apart
function withSub(material, product, offers) {
  const sub = product.subCategoryName;
  const isHalf = material.key === "sand" || material.key === "gitti";
  return isHalf && sub && offers.every((o) => o.product.subCategoryName === sub) ? `${material.to}?sub=${encodeURIComponent(sub)}` : material.to;
}

// Whole rupees on the board from ₹100 up, rounded up so nobody is promised less than they will pay
export const boardRate = (rate) => `₹${rupees(rate >= 100 ? Math.ceil(round2(rate)) : round2(rate))}`;

/** What one kilogram of this TMT costs in a thickness; bars are turned into kg. Null when it isn't sold. */
export function perKgRate(tmt, mm) {
  const size = findSize(tmt, mm);
  if (!size) return null;
  return tmt.sellBy === "PIECE" ? round2(size.rate / size.kgPerBar) : size.rate;
}

/** "Mon, 28 December" in India, whatever the visitor's clock says */
export const indiaDate = (now = new Date()) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "long" }).format(now);
