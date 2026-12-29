// Today's prices of one district, as text for the assistant. Every product gets a short code ("P7"): the assistant names
// products by code, and the site shows them from its own catalogue. Built from the public catalogue, so nothing in it is private.
const { isTintablePaint, readColorantRates } = require("../colorantRates");
const { indiaToday } = require("../coupons");
const { districtFee } = require("../orderTotals");
const { packsOf, soldInPacksOnly } = require("../packs");
const { readPaintRates, sellableTins, tinLabel } = require("../paintPricing");
const { formatQty, isLoose, resolveTmt, sellableSizes, sizeText, unitWord } = require("../steelPricing");

// More than this many products: the cheapest of each category, and those the customer's words point to
const MAX_PRODUCTS = 150;
const MAX_MATCHES = 40;

const rupees = (n) => `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
// Names are written by shops: one line, without the mark between columns
const plain = (text, max = 90) => String(text ?? "").replace(/[|\s]+/g, " ").trim().slice(0, max);

function deliveryOf({ sellBy, delivery: { limitKg, below, above } }) {
  const limit = formatQty(sellBy === "CFT" ? "CFT" : "KG", limitKg);
  const cost = (n) => (Number(n) > 0 ? rupees(n) : "free");
  return Number(below) === Number(above) ? `delivery ${cost(below)}` : `delivery ${cost(below)} below ${limit}, ${cost(above)} from ${limit}`;
}

// What the shop charges, or null while it has set no price
function priceOf(listing) {
  const tmt = resolveTmt(listing.masterProduct?.customPacks, listing.customPacks);
  if (tmt) {
    const rates = sellableSizes(tmt).map((s) => `${sizeText(tmt.sellBy, s.mm)} ${rupees(s.rate)}`.trim());
    if (rates.length === 0) return null;
    const steps = tmt.slabs.map((s) => `${s.pct}% off from ${formatQty(isLoose(tmt) ? "CFT" : "KG", s.minKg)}`);
    const smallest = isLoose(tmt) ? [`smallest order ${formatQty("CFT", tmt.minQty)}`] : [];
    return [`per ${unitWord(tmt.sellBy)}: ${rates.join(", ")}`, ...steps, ...smallest, deliveryOf(tmt)].join("; ");
  }
  const tins = sellableTins(readPaintRates(listing.customPacks));
  if (tins.length > 0) return tins.map((t) => `${tinLabel(t.ml)} ${rupees(t.price)}`).join(", ");
  const unit = plain(listing.unit, 30) || "unit";
  // A pack that costs more than its MRP is a typing mistake
  const mrp = Number(listing.mrp) || Infinity;
  const packs = packsOf(listing).filter((p) => p.price <= mrp * p.qty + 1).map((p) => `${p.qty} for ${rupees(p.price)} (${rupees(p.price / p.qty)} each)`);
  if (soldInPacksOnly(listing)) return packs.length > 0 ? `${unit}, only in packs: ${packs.join(", ")}` : null;
  if (!(Number(listing.price) > 0)) return null;
  return [`${unit} ${rupees(listing.price)}`, ...packs].join(", ");
}

function stockOf(listing) {
  if (isLoose(resolveTmt(listing.masterProduct?.customPacks, listing.customPacks)) || listing.stockQty === null || listing.stockQty === undefined) return "";
  const left = Number(listing.stockQty);
  const smallest = soldInPacksOnly(listing) ? Math.min(...packsOf(listing).map((p) => p.qty)) : 1;
  if (!(left >= smallest)) return "sold out today";
  return left < 1000 ? `${left} ${readPaintRates(listing.customPacks) ? "litres " : ""}in stock` : "";
}

function rowOf(listing) {
  const price = priceOf(listing);
  if (!price) return null;
  const name = plain(listing.name || listing.masterProduct?.name);
  const brand = plain(listing.brand || listing.masterProduct?.brand, 40);
  const kind = [...new Set([brand, listing.type, listing.grade].map((t) => plain(t, 50)))].filter((t) => t && !name.toLowerCase().includes(t.toLowerCase()));
  const category = plain(listing.categoryName, 40) || "Other";
  return {
    id: listing.id,
    group: `${category} from ${plain(listing.vendor?.shopName, 60) || "a shop"}`,
    category,
    price: Number(listing.price) || 0,
    text: [name, kind.join(", "), price, stockOf(listing)].filter(Boolean).join(" | "),
  };
}

// Shops that mix colours. The prices in the list are for the paint as it comes, and so is paint in packs of several tins.
function coloursOf(listings) {
  const shops = new Map();
  for (const l of listings) {
    const rates = isTintablePaint(l) && packsOf(l).length === 0 ? readColorantRates(l.vendor?.colorantRates) : null;
    if (rates) shops.set(plain(l.vendor.shopName, 60), rates);
  }
  return [...shops].sort(([a], [b]) => a.localeCompare(b)).map(([shop, { light, medium, dark }]) =>
    `Paints from ${shop} can be mixed in a colour, chosen on the paint's page. More for each litre: light ${rupees(light)}, medium ${rupees(medium)}, dark ${rupees(dark)}.`);
}

const wordsOf = (text) => new Set(String(text || "").toLowerCase().match(/[a-z0-9]{3,}/g) || []);

function rulesOf(region, marts, wallet, coupons, today) {
  const fee = districtFee(region);
  const free = wallet?.freeDeliveryEnabled ? `, free once these goods reach ${rupees(wallet.freeDeliveryMinAmount)}` : "";
  const tmtMart = (marts || []).find((m) => m.slug === "tmt" && m.isActive);
  const cashback = wallet?.cashbackEnabled && Number(wallet.cashbackValue) > 0;
  const share = wallet?.cashbackType === "FLAT" ? rupees(wallet.cashbackValue) : `${Number(wallet?.cashbackValue)}% of the material cost`;
  const open = (coupons || []).filter((c) => c.isActive && (!c.expiryDate || c.expiryDate >= today));
  return [
    "Delivery of TMT, sand and gitti is in each line and counts everything of that kind from one shop together.",
    fee > 0 ? `Delivery of everything else: ${rupees(fee)} for each shop in the order${free}.` : "Delivery of everything else is free.",
    tmtMart && `TMT: at least ${formatQty("KG", tmtMart.minQty)} from one shop, sizes can be mixed.`,
    cashback && `Cashback: ${share} comes to the BuildCity wallet after delivery${Number(wallet.minOrderForCashback) > 0 ? `, for orders with ${rupees(wallet.minOrderForCashback)} or more of material` : ""}${wallet.cashbackType !== "FLAT" && Number(wallet.maxCashbackCap) > 0 ? `, at most ${rupees(wallet.maxCashbackCap)} an order` : ""}.`,
    ...open.map((c) => `Coupon ${plain(c.code, 30)}: ${rupees(c.discountAmount)} off${Number(c.minOrder) > 0 ? ` from ${rupees(c.minOrder)} of material` : ""}${c.expiryDate ? `, until ${c.expiryDate}` : ""}.`),
  ].filter(Boolean);
}

/**
 * catalogue: the public catalogue. said: what the customer wrote, to find products in a long list.
 * Returns { district, text, more, idOf(code), codeOf(id) }, or null for a district that doesn't exist.
 * text stays the same until a price changes, so the AI service can keep it; more holds only what this question needs.
 */
function priceList({ catalogue, regionId, wallet = null, said = "", now = Date.now(), max = MAX_PRODUCTS }) {
  const region = catalogue.regions.find((r) => r.id === regionId);
  if (!region) return null;
  const listings = catalogue.listings.filter((l) => (l.regionId || l.vendor?.regionId) === regionId);
  const rows = listings
    .map(rowOf)
    .filter(Boolean)
    .sort((a, b) => a.group.localeCompare(b.group) || a.price - b.price || a.id.localeCompare(b.id));
  rows.forEach((row, i) => { row.code = `P${i + 1}`; });

  const categories = [...new Set(rows.map((r) => r.category))];
  const each = Math.floor(max / Math.max(1, categories.length));
  const cheapest = (category) => rows.filter((r) => r.category === category).sort((a, b) => a.price - b.price).slice(0, each);
  const main = rows.length <= max ? rows : rows.filter((r) => cheapest(r.category).includes(r));
  const asked = wordsOf(said);
  const rest = rows.length <= max ? [] : rows.filter((r) => !main.includes(r) && [...wordsOf(r.text)].some((w) => asked.has(w))).slice(0, MAX_MATCHES);

  const today = indiaToday(now);
  const lines = (some) => some.flatMap((r, i) => [...(i === 0 || some[i - 1].group !== r.group ? [`\n${r.group}`] : []), `${r.code} | ${r.text}`]);
  const day = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
  const text = [
    `District: ${plain(region.name, 40)}. Today: ${day}.`,
    ...rulesOf(region, catalogue.marts, wallet, catalogue.coupons, today),
    ...coloursOf(listings),
    ...(rows.length > 0 ? ["\nEach line: code | product | kind | price today | stock"] : ["Nothing is on sale in this district today."]),
    ...lines(main),
  ].join("\n");

  const ids = new Map(rows.map((r) => [r.code, r.id]));
  const codes = new Map(rows.map((r) => [r.id, r.code]));
  return {
    district: plain(region.name, 40),
    text,
    more: lines(rest).join("\n").trim(),
    idOf: (code) => ids.get(code) || null,
    codeOf: (id) => codes.get(id) || null,
  };
}

module.exports = { priceList };
