// Turns what a job needs (materialEstimate.js) or a list asks for (askedList.js) into what can be ordered in this
// district, and what it costs there. Display only: the server works out the price of every order again.
import { isAvailable } from "./availability.js";
import { districtProducts, martProducts } from "./categoryMarts.js";
import { isBuildingCement, looseKind, sandGrade, wallPaintPlace } from "./materialKinds.js";
import { makePackCartItem } from "./packCart.js";
import { makePaintCartItem, tinChoices } from "./paintCart.js";
import { tinLabel } from "./paintPricing.js";
import { rupees } from "./priceDisplay.js";
import { generateProductPacks, isPackOnly, unitCount } from "./productPacks.js";
import { perKgRate } from "./rates.js";
import { MAX_LOOSE_QTY, NO_SIZE, discountedRate, findSize, formatQty, isLoose, round2, sellableSizes, slabPct } from "./steelPricing.js";
import { barsFor, makeTmtCartItem, priceCartItems } from "./tmtCart.js";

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

// Bags of cement, and everything else that is sold by the piece
function packOffer(product, need) {
  const packs = generateProductPacks(product).filter((p) => p.isBulk || !isPackOnly(product));
  const cover = cheapestCover(need.qty, packs.map((pack) => ({ size: pack.qty, price: pack.price, pack })));
  if (!cover) return null;
  const units = cover.reduce((sum, { option, count }) => sum + option.size * count, 0);
  const inPacks = cover.some(({ option }) => option.size > 1) && !isOnePack(cover);
  return {
    cost: total(cover),
    buy: `${unitCount(units, product.unit)}${inPacks ? `: ${makeUp(cover, String)}` : ""}`,
    ...(units > stockOf(product) ? tooLittle(unitCount(stockOf(product), product.unit)) : { lines: cover.map(({ option, count }) => ({ item: makePackCartItem(product, option.pack), qty: count })) }),
  };
}

function looseOffer(product, need) {
  const { tmt } = product;
  // 20 mm is the usual gitti for concrete
  const size = findSize(tmt, need.mm || 20) || findSize(tmt, 20) || sellableSizes(tmt)[0];
  if (!size) return null;
  const qty = Math.max(tmt.minQty, Math.ceil(need.qty / 10) * 10);
  const { items: [priced] } = priceCartItems([makeTmtCartItem(product, size.mm, qty)]);
  const isOther = Boolean(need.mm) && size.mm !== need.mm;
  const notes = [
    isOther && (size.mm === NO_SIZE ? "This shop doesn't sort it by size." : `This is ${size.mm} mm, not ${need.mm} mm.`),
    need.qty < tmt.minQty && `The smallest order is ${rupees(tmt.minQty)} CFT.`,
  ];
  return {
    cost: round2(priced.price * qty),
    buy: `${rupees(qty)} CFT${need.mm && size.mm !== NO_SIZE ? `, ${size.mm} mm` : ""}`,
    missing: isOther ? 1 : 0,
    ...(qty > MAX_LOOSE_QTY
      ? { short: true, note: `One order can have up to ${rupees(MAX_LOOSE_QTY)} CFT.` }
      : { note: notes.filter(Boolean).join(" "), sizes: [{ mm: size.mm, qty }] }),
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

// Bars whose thickness is known, all of one brand: need.sizes is [{ mm, kg, bars? }]
function barsOffer(product, need, { tmtMinKg }) {
  const { tmt } = product;
  const sizes = need.sizes.flatMap(({ mm, kg, bars }) => {
    const size = findSize(tmt, mm);
    return size ? [{ mm, qty: tmt.sellBy === "PIECE" ? bars || barsFor(kg, size.kgPerBar) : Math.ceil(kg) }] : [];
  });
  if (sizes.length === 0) return null;
  const { items } = priceCartItems(sizes.map(({ mm, qty }) => makeTmtCartItem(product, mm, qty)));
  const kg = Math.ceil(items.reduce((sum, i) => sum + i.kg, 0));
  const lacks = need.sizes.filter(({ mm }) => !findSize(tmt, mm)).map(({ mm }) => mm);
  const has = stockOf(product);
  const isShort = tmt.sellBy === "KG" ? kg > has : items.reduce((sum, i) => sum + i.qty, 0) > has;
  const notes = [
    lacks.length > 0 && `Without ${lacks.join(" and ")} mm, which this shop doesn't sell.`,
    kg < tmtMinKg && `TMT orders start at ${rupees(tmtMinKg)} kg.`,
  ];
  return {
    cost: round2(items.reduce((sum, i) => sum + round2(i.price * i.qty), 0)),
    buy: items.map((i) => `${i.sizeMm} mm: ${formatQty(tmt.sellBy, i.qty)}`).join(", "),
    missing: lacks.length,
    ...(isShort ? tooLittle(formatQty(tmt.sellBy, has)) : { note: notes.filter(Boolean).join(" "), sizes }),
  };
}

// Which thickness goes where is for the engineer's drawing: only the cost is worked out, at the rate of 12 mm
function tmtOffer(product, need, options) {
  if (need.sizes) return barsOffer(product, need, options);
  const { tmtMinKg } = options;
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

const sandFits = (need) => (product) => looseKind(product) === "sand" && (!need.kind || [need.kind, null].includes(sandGrade(product)));
const wallPaintFits = (need) => (product) => (need.kind ? wallPaintPlace(product) === need.kind : wallPaintPlace(product) !== null);

const SHELVES = {
  cement: { mart: "cement", fits: () => isBuildingCement },
  tmt: { mart: "steel", fits: () => (p) => Boolean(p.tmt) && !isLoose(p.tmt) },
  sand: { mart: "sand", fits: sandFits },
  gitti: { mart: "sand", fits: () => (p) => looseKind(p) === "gitti" },
  paint: { mart: "paints", fits: wallPaintFits },
};

// How a product is sold decides how its cost is worked out
function offerOf(product, need, options) {
  if (product.tmt) return isLoose(product.tmt) ? looseOffer(product, need) : tmtOffer(product, need, options);
  return need.unit === "litre" ? paintOffer(product, need) : packOffer(product, need);
}

/**
 * Every product on sale here for this need, cheapest first: [{ product, cost, buy, note, short, missing, lines, sizes }].
 * need: { material, kind?, unit, qty } of a job; a list can add the product it names (productId), the size of gitti (mm)
 * and the thickness of bars (sizes). A named product is always among them, also one of another kind.
 * short: the shop can't send all of it in one order; the note says why. These come last and have neither lines nor sizes.
 * missing: how many of the asked sizes the shop doesn't have. buy: what to order, such as "45 bags: 2 × 20 + 5".
 * lines: ready for addItem(item, qty). sizes: for addTmt(product, mm, qty). TMT bars have neither while the thickness is still to be chosen.
 */
export function needOffers(need, products, region, tmtMart = null) {
  const shelf = SHELVES[need.material];
  const fitting = shelf ? martProducts(products, region, shelf.mart).filter(shelf.fits(need)) : [];
  const named = need.productId && !fitting.some((p) => p.id === need.productId) ? districtProducts(products, region).filter((p) => p.id === need.productId) : [];
  const options = { tmtMinKg: tmtMart?.isActive ? tmtMart.minQty : 0 };
  return [...named, ...fitting]
    .filter(isAvailable)
    .map((product) => ({ product, ...offerOf(product, need, options) }))
    .filter((o) => o.cost > 0)
    .sort((a, b) => Boolean(a.short) - Boolean(b.short) || (a.missing || 0) - (b.missing || 0) || a.cost - b.cost || a.product.name.localeCompare(b.product.name));
}

const MATERIAL_NAMES = { cement: "Cement", tmt: "TMT bars", gitti: "Gitti", bricks: "Bricks", paint: "Wall paint" };
const KIND_NAMES = { coarse: "Sand for concrete", fine: "Sand for mortar and plaster", inside: "Inside wall paint", outside: "Outside wall paint" };

/** "Sand for concrete" when a job needs two kinds of it, else just "Sand". Anything else has a name of its own. */
export function needName(need, needs) {
  if (need.name) return need.name;
  const isTwo = needs.filter((n) => n.material === need.material).length > 1;
  if (need.kind && (isTwo || need.material === "paint")) return KIND_NAMES[need.kind];
  return MATERIAL_NAMES[need.material] || "Sand";
}

/** The materials in the middle of a sentence. A product that is none of them has only its own name. */
export const SHORT_NAMES = { cement: "cement", tmt: "TMT", sand: "sand", gitti: "gitti", bricks: "bricks", paint: "paint" };
const SHORT_KINDS = { coarse: "concrete sand", fine: "plaster sand", inside: "inside paint", outside: "outside paint" };

/** What a price leaves out: ["sand", "bricks"], but "plaster sand" while the other sand is in it. rows: [{ need, name, offer }] */
export function leftOut(rows) {
  const isPartlyIn = ({ material }) => rows.some((row) => row.offer && row.need.material === material);
  const names = rows.filter((row) => !row.offer).map(({ need, name }) => (isPartlyIn(need) && SHORT_KINDS[need.kind]) || SHORT_NAMES[need.material] || name);
  return [...new Set(names)];
}

/** "29 bags", "285 kg", "8 litres" */
export const needQty = ({ qty, unit }) => (unit === "kg" || unit === "CFT" ? `${rupees(qty)} ${unit}` : unitCount(qty, unit));

/** One row of a list. Two lines with the same key are the same thing and are added together. */
export const needKey = (need) =>
  [need.material, need.kind || "", ...[need.productId, need.mm && `${need.mm}mm`, need.sizes && "sizes"].filter(Boolean)].join("-");
