// Turns what a job needs (materialEstimate.js) into what can be ordered in this district, and what it costs there.
// Display only: the server works out the price of every order again.
import { isAvailable } from "./availability.js";
import { martProducts } from "./categoryMarts.js";
import { isCementBag, looseKind, sandGrade, wallPaintPlace } from "./materialKinds.js";
import { makePackCartItem } from "./packCart.js";
import { makePaintCartItem, tinChoices } from "./paintCart.js";
import { tinLabel } from "./paintPricing.js";
import { rupees } from "./priceDisplay.js";
import { generateProductPacks, isPackOnly, unitCount } from "./productPacks.js";
import { perKgRate } from "./rates.js";
import { MAX_LOOSE_QTY, discountedRate, findSize, isLoose, round2, sellableSizes, slabPct } from "./steelPricing.js";
import { makeTmtCartItem, priceCartItems } from "./tmtCart.js";

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/**
 * The cheapest way to get at least `need` out of packs: [{ option, count }], biggest pack first; null when it can't be done.
 * options: [{ size, price }], sizes in whole numbers.
 */
export function cheapestCover(need, options) {
  const usable = options.filter((o) => o.size > 0 && o.price > 0).sort((a, b) => b.size - a.size);
  if (usable.length === 0 || !(need > 0)) return null;
  const step = usable.map((o) => o.size).reduce(gcd);
  const target = Math.ceil(need / step);
  const cost = [0];
  const last = [null];
  for (let n = 1; n <= target; n += 1) {
    cost[n] = Infinity;
    for (const option of usable) {
      const total = cost[Math.max(0, n - option.size / step)] + option.price;
      // Whole paise: two ways that cost the same keep the bigger pack
      if (total < cost[n] - 0.004) {
        cost[n] = total;
        last[n] = option;
      }
    }
  }
  const counts = new Map();
  for (let n = target; n > 0; n -= last[n].size / step) counts.set(last[n], (counts.get(last[n]) || 0) + 1);
  return usable.filter((o) => counts.has(o)).map((option) => ({ option, count: counts.get(option) }));
}

// "2 × 20 + 5": how the quantity is made up, when it is more than one pack or tin
const makeUp = (cover, name) => cover.map(({ option, count }) => (count > 1 ? `${count} × ${name(option.size)}` : name(option.size))).join(" + ");
const isOnePack = (cover) => cover.length === 1 && cover[0].count === 1;

const total = (cover) => round2(cover.reduce((sum, { option, count }) => sum + option.price * count, 0));

// The shop has less than the job needs. What it all costs is still worth knowing, but it can't go into the cart in one go.
const stockOf = (product) => Number(product.stockQty ?? Infinity);
const tooLittle = (has) => ({ short: true, note: `Only ${has} in stock.` });

function cementOffer(product, need) {
  if (!isCementBag(product.unit)) return null;
  const packs = generateProductPacks(product).filter((p) => p.isBulk || !isPackOnly(product));
  const cover = cheapestCover(need.qty, packs.map((pack) => ({ size: pack.qty, price: pack.price, pack })));
  if (!cover) return null;
  const bags = cover.reduce((sum, { option, count }) => sum + option.size * count, 0);
  const inPacks = cover.some(({ option }) => option.size > 1) && !isOnePack(cover);
  return {
    cost: total(cover),
    buy: `${unitCount(bags, "Bag")}${inPacks ? `: ${makeUp(cover, String)}` : ""}`,
    ...(bags > stockOf(product) ? tooLittle(unitCount(stockOf(product), "Bag")) : { lines: cover.map(({ option, count }) => ({ item: makePackCartItem(product, option.pack), qty: count })) }),
  };
}

function looseOffer(product, need) {
  const { tmt } = product;
  // 20 mm is the usual gitti for concrete
  const size = findSize(tmt, 20) || sellableSizes(tmt)[0];
  if (!size) return null;
  const qty = Math.max(tmt.minQty, Math.ceil(need.qty / 10) * 10);
  const { items: [priced] } = priceCartItems([makeTmtCartItem(product, size.mm, qty)]);
  return {
    cost: round2(priced.price * qty),
    buy: `${rupees(qty)} CFT`,
    ...(qty > MAX_LOOSE_QTY
      ? { short: true, note: `One order can have up to ${rupees(MAX_LOOSE_QTY)} CFT.` }
      : { note: need.qty < tmt.minQty ? `The smallest order is ${rupees(tmt.minQty)} CFT.` : "", tmt: { product, mm: size.mm, qty } }),
  };
}

function paintOffer(product, need) {
  const tins = tinChoices(product).filter((t) => t.ml > 0);
  const cover = cheapestCover(need.qty * 1000, tins.map((tin) => ({ size: tin.ml, price: tin.price, tin })));
  if (!cover) return null;
  const litres = cover.reduce((sum, { option, count }) => sum + option.size * count, 0) / 1000;
  // A paint with one tin size counts its stock in tins, the others in litres
  const inTins = tins.some((t) => t.single);
  const isShort = (inTins ? cover[0].count : litres) > stockOf(product);
  return {
    cost: total(cover),
    buy: `${rupees(litres)} L${isOnePack(cover) ? "" : `: ${makeUp(cover, tinLabel)}`}`,
    ...(isShort ? tooLittle(unitCount(stockOf(product), inTins ? "Tin" : "Litre")) : { lines: cover.map(({ option, count }) => ({ item: makePaintCartItem(product, option.tin), qty: count })) }),
  };
}

// Which thickness goes where is for the engineer's drawing: only the cost is worked out, at the rate of 12 mm
function tmtOffer(product, need, { tmtMinKg }) {
  const { tmt } = product;
  const rate = perKgRate(tmt, 12) || Math.min(...sellableSizes(tmt).map((s) => perKgRate(tmt, s.mm)));
  if (!Number.isFinite(rate)) return null;
  const kg = Math.max(need.qty, tmtMinKg);
  return {
    cost: round2(kg * discountedRate(rate, slabPct(tmt.slabs, kg))),
    buy: `${rupees(kg)} kg`,
    note: need.qty < tmtMinKg ? `TMT orders start at ${rupees(tmtMinKg)} kg.` : "",
    ...(tmt.sellBy === "KG" && kg > stockOf(product) ? tooLittle(`${rupees(stockOf(product))} kg`) : {}),
  };
}

const sandFits = (need) => (product) => looseKind(product) === "sand" && [need.kind, null].includes(sandGrade(product));

const SHELVES = {
  cement: { mart: "cement", fits: () => () => true, offer: cementOffer },
  tmt: { mart: "steel", fits: () => (p) => Boolean(p.tmt) && !isLoose(p.tmt), offer: tmtOffer },
  sand: { mart: "sand", fits: sandFits, offer: looseOffer },
  gitti: { mart: "sand", fits: () => (p) => looseKind(p) === "gitti", offer: looseOffer },
  paint: { mart: "paints", fits: (need) => (p) => wallPaintPlace(p) === need.kind, offer: paintOffer },
};

/**
 * Every product on sale here for this need, cheapest first: [{ product, cost, buy, note, short, lines, tmt }].
 * short: the shop can't send all of it in one order; the note says why. These come last and have neither lines nor tmt.
 * buy: what to order, such as "45 bags: 2 × 20 + 5".
 * lines: ready for addItem(item, qty). tmt: for addTmt(product, mm, qty). TMT bars have neither: the thickness is still to be chosen.
 */
export function needOffers(need, products, region, tmtMart = null) {
  const shelf = SHELVES[need.material];
  if (!shelf) return [];
  const options = { tmtMinKg: tmtMart?.isActive ? tmtMart.minQty : 0 };
  return martProducts(products, region, shelf.mart)
    .filter((p) => isAvailable(p) && shelf.fits(need)(p))
    .map((product) => ({ product, ...shelf.offer(product, need, options) }))
    .filter((o) => o.cost > 0)
    .sort((a, b) => Boolean(a.short) - Boolean(b.short) || a.cost - b.cost || a.product.name.localeCompare(b.product.name));
}

const MATERIAL_NAMES = { cement: "Cement", tmt: "TMT bars", gitti: "Gitti", bricks: "Bricks" };
const KIND_NAMES = { coarse: "Sand for concrete", fine: "Sand for mortar and plaster", inside: "Inside wall paint", outside: "Outside wall paint" };

/** "Sand for concrete" when a job needs two kinds of it, else just "Sand" */
export function needName(need, needs) {
  const isTwo = needs.filter((n) => n.material === need.material).length > 1;
  if (need.kind && (isTwo || need.material === "paint")) return KIND_NAMES[need.kind];
  return MATERIAL_NAMES[need.material] || "Sand";
}

/** "29 bags", "285 kg", "8 litres" */
export const needQty = ({ qty, unit }) => `${rupees(qty)} ${qty === 1 || unit === "kg" || unit === "CFT" ? unit : `${unit}s`}`;
