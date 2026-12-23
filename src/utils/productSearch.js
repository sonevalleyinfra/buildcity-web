// What a customer types in Search -> the listings that match. Pure, so the Search page stays thin.
// Every word typed must start a word in the product's name, brand, category, type, grade, thicknesses, pack, shop or description.

import { isLoose, NO_SIZE } from "./steelPricing.js";

// Words builders use for the same thing. A typed word matches if it or its other name is found.
const OTHER_NAMES = {
  sariya: "tmt", saria: "tmt", sarya: "tmt", rod: "tmt", rods: "tmt", bar: "tmt", bars: "tmt", rebar: "tmt", rebars: "tmt",
  "सरिया": "tmt", "छड़": "tmt", "सीमेंट": "cement", siment: "cement", "स्टील": "steel", bori: "bag", "बोरी": "bag",
  balu: "sand", baalu: "sand", ret: "sand", reta: "sand", bajri: "sand", "बालू": "sand", "रेत": "sand",
  giti: "gitti", gitty: "gitti", rodi: "gitti", aggregate: "gitti", aggregates: "gitti", "गिट्टी": "gitti",
  moram: "morang", morrum: "morang", "मोरंग": "morang",
};

// Values the app fills in when a vendor left a field empty: nobody searches for these
const FILLERS = new Set(["standard", "standard grade", "unit", "district vendor", "buildcity certified"]);

// Lower case, punctuation out. "12 mm" and "Fe 550 D" are also kept joined, so "12mm" and "fe550d" find them.
function words(text) {
  const plain = String(text || "").toLowerCase().normalize("NFC").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  if (!plain) return [];
  const joined = plain.replace(/\b(\d+) (mm|kg|ltr|l|m)\b/g, "$1$2").replace(/\bfe (\d{3}) ?(sd|d|s)?\b/g, "fe$1$2");
  return [...new Set(`${plain} ${joined}`.split(" "))];
}

// What was typed, as the words to look for: "12 mm TMT" -> ["12mm", "tmt"]
function queryWords(query) {
  const plain = String(query || "").toLowerCase().normalize("NFC").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  if (!plain) return [];
  return plain.replace(/\b(\d+) (mm|kg|ltr|l|m)\b/g, "$1$2").replace(/\bfe (\d{3}) ?(sd|d|s)?\b/g, "fe$1$2").split(" ");
}

const kept = (value) => (value && !FILLERS.has(String(value).toLowerCase().trim()) ? value : "");

// The words a listing can be found by. main: what the product is; rest: its description and shop.
function listingWords(p) {
  // Sand with one rate has no size to search by
  const sizes = (p.tmt?.sizes || []).filter((s) => s.active && !(isLoose(p.tmt) && s.mm === NO_SIZE)).map((s) => `${s.mm}mm`);
  const main = [p.name, kept(p.brand), p.categoryName || p.category?.name, p.subCategoryName, kept(p.type), kept(p.grade), kept(p.unit), ...sizes];
  const rest = [p.desc || p.description, kept(p.vendorName || p.vendor?.shopName)];
  // name: what the product itself is called, ahead of the category it sits in ("gitti" before sand in "Sand & Gitti")
  return { name: [p.name, p.subCategoryName].flatMap(words), main: main.flatMap(words), rest: rest.flatMap(words) };
}

const starts = (list, word) => list.some((w) => w.startsWith(word));
const found = (list, word) => starts(list, word) || (OTHER_NAMES[word] ? starts(list, OTHER_NAMES[word]) : false);

function matchAll(indexed, typed) {
  const hits = indexed
    .map(({ listing, name, main, rest }) => {
      if (!typed.every((w) => found(main, w) || found(rest, w))) return null;
      return { listing, rank: typed.every((w) => found(name, w)) ? 0 : typed.every((w) => found(main, w)) ? 1 : 2 };
    })
    .filter(Boolean);
  // Products named for what was searched come first, then those that are it, then those that only mention it
  return [0, 1, 2].flatMap((rank) => hits.filter((h) => h.rank === rank)).map((h) => h.listing);
}

// Letters that differ between two words, counting a swap of neighbours as one (Damerau-Levenshtein)
function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

// The nearest word the catalogue knows, for a word of 4 letters or more that is one letter off (two for long words)
function nearestWord(word, known) {
  if (word.length < 4 || /\d/.test(word)) return word;
  const allowed = word.length >= 8 ? 2 : 1;
  let best = word;
  let bestDistance = allowed + 1;
  for (const k of known) {
    if (Math.abs(k.length - word.length) > allowed) continue;
    const distance = editDistance(word, k);
    if (distance < bestDistance) [best, bestDistance] = [k, distance];
  }
  return best;
}

/**
 * listings: what is on sale in the district. Returns { results, corrected }.
 * corrected is the spelling that was searched instead, when the words as typed found nothing; otherwise null.
 */
export function searchProducts(listings, query) {
  const typed = queryWords(query);
  if (typed.length === 0) return { results: [], corrected: null };
  const indexed = (listings || []).map((listing) => ({ listing, ...listingWords(listing) }));
  const results = matchAll(indexed, typed);
  if (results.length > 0) return { results, corrected: null };

  const known = new Set([...indexed.flatMap((i) => i.main).filter((w) => w.length >= 4 && !/\d/.test(w)), ...Object.keys(OTHER_NAMES)]);
  const respelt = typed.map((w) => (found([...known], w) ? w : nearestWord(w, known)));
  if (respelt.join(" ") === typed.join(" ")) return { results: [], corrected: null };
  const second = matchAll(indexed, respelt);
  return second.length > 0 ? { results: second, corrected: respelt.join(" ") } : { results: [], corrected: null };
}

/** Things worth searching for here: the categories on sale, then the brands, most products first */
export function searchSuggestions(listings, limit = 6) {
  const count = (pick) => {
    const tally = new Map();
    for (const p of listings || []) {
      const name = String(pick(p) || "").trim();
      if (name) tally.set(name, (tally.get(name) || 0) + 1);
    }
    return [...tally.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  };
  const names = [...count((p) => p.categoryName || p.category?.name), ...count((p) => kept(p.brand))];
  const seen = new Set();
  return names.filter((n) => !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase())).slice(0, limit);
}
