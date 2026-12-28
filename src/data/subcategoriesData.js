export const DEFAULT_SUBCATEGORIES = {
  paints: [
    "Interior",
    "Exterior",
    "Wall Putty",
    "Primer",
    "Enamel & Wood",
    "Waterproofing",
  ],
  cement: ["PPC", "OPC 53", "OPC 43", "White Cement"],
  steel: ["TMT Bars", "Binding Wire", "Structural Steel", "MS Pipes"],
  plumbing: ["CPVC Pipes", "UPVC & SWR", "Water Tanks", "Taps & Valves"],
  electrical: ["Wires & Cables", "Switches & Sockets", "MCB & Distribution", "Lighting & Fans"],
  tiles: ["Floor Tiles", "Wall Tiles", "Parking & Outdoor", "Tile Adhesive & Grout"],
  sanitary: ["Wash Basins", "WC & Commodes", "Kitchen Sinks", "Bath Accessories"],
  hardware: ["Locks & Hinges", "Power Tools", "Fasteners & Nails", "Adhesives & Sealants"],
  "crushed stone": ["Aggregates & Gitti", "River Sand & Balu", "Stone Dust & Bricks"],
  "sand & gitti": ["Sand", "Gitti", "Stone Dust"],
};

const SUBCATEGORY_RULES = {
  paints: [
    { name: "Wall Putty", include: ["putty", "wall care", "wallmaxx"] },
    { name: "Primer", include: ["primer", "basecoat", "seal-o-primer"] },
    { name: "Waterproofing", include: ["waterproof", "damp proof", "smartcare", "raincoat", "newcoat", "fixit"] },
    { name: "Enamel & Wood", include: ["enamel", "wood", "varnish", "melamine", "pu finish", "apcolite"] },
    {
      name: "Exterior",
      include: ["exterior", "apex", "ultima", "weathercoat", "weather coat", "ace", "anti-algal", "outside"],
      exclude: ["interior"],
    },
    {
      name: "Interior",
      include: ["interior", "royale", "tractor", "silk", "calista", "style", "emulsion", "distemper", "luster", "one"],
      exclude: ["exterior", "apex", "weathercoat"],
    },
  ],
  cement: [
    { name: "White Cement", include: ["white cement", "birla white", "jk white"] },
    { name: "OPC 53", include: ["opc 53", "opc-53", "53 grade"] },
    { name: "OPC 43", include: ["opc 43", "opc-43", "43 grade"] },
    { name: "PPC", include: ["ppc", "pozzolana", "champion", "kawach", "perfect plus", "shakti", "super"] },
  ],
  steel: [
    { name: "Binding Wire", include: ["binding wire", "gi wire", "wire"] },
    { name: "MS Pipes", include: ["ms pipe", "square pipe", "round pipe", "gi pipe"] },
    { name: "Structural Steel", include: ["angle", "channel", "beam", "plate", "sheet", "girder"] },
    { name: "TMT Bars", include: ["tmt", "saria", "rebar", "550d", "500d", "tiscon", "panther", "kamdhenu"] },
  ],
  plumbing: [
    { name: "Water Tanks", include: ["tank", "sintex", "overhead"] },
    { name: "Taps & Valves", include: ["tap", "faucet", "bib cock", "valve", "mixer", "shower", "angle cock"] },
    { name: "UPVC & SWR", include: ["upvc", "swr", "drainage", "sewer"] },
    { name: "CPVC Pipes", include: ["cpvc", "pipe", "elbow", "tee", "coupler", "solvent"] },
  ],
  electrical: [
    { name: "Wires & Cables", include: ["wire", "cable", "frls", "copper", "polycab", "finolex"] },
    { name: "Switches & Sockets", include: ["switch", "socket", "modular", "plate", "regulator", "anchor", "legrand"] },
    { name: "MCB & Distribution", include: ["mcb", "rccb", "db", "distribution", "isolator", "breaker"] },
    { name: "Lighting & Fans", include: ["led", "bulb", "batten", "panel light", "fan", "flood"] },
  ],
  tiles: [
    { name: "Tile Adhesive & Grout", include: ["adhesive", "grout", "epoxy", "roff", "laticrete"] },
    { name: "Parking & Outdoor", include: ["parking", "outdoor", "heavy duty", "paver"] },
    { name: "Wall Tiles", include: ["wall tile", "kitchen tile", "bathroom wall", "elevation"] },
    { name: "Floor Tiles", include: ["floor", "vitrified", "gvt", "pgvt", "2x2", "4x2", "marble", "granite"] },
  ],
  sanitary: [
    { name: "Kitchen Sinks", include: ["sink", "stainless steel sink"] },
    { name: "Wash Basins", include: ["basin", "vanity", "pedestal"] },
    { name: "WC & Commodes", include: ["commode", "wc", "toilet", "ewc", "cistern", "seat"] },
    { name: "Bath Accessories", include: ["towel", "mirror", "soap", "health faucet", "jet spray"] },
  ],
  hardware: [
    { name: "Power Tools", include: ["drill", "grinder", "cutter", "machine", "bosch", "tool"] },
    { name: "Locks & Hinges", include: ["lock", "hinge", "handle", "tower bolt", "aldrop"] },
    { name: "Fasteners & Nails", include: ["nail", "screw", "bolt", "nut", "anchor", "fastener"] },
    { name: "Adhesives & Sealants", include: ["fevicol", "adhesive", "silicone", "sealant", "tape", "glue"] },
  ],
  "crushed stone": [
    { name: "River Sand & Balu", include: ["sand", "balu", "morrum", "son"] },
    { name: "Stone Dust & Bricks", include: ["dust", "brick", "aac", "block"] },
    { name: "Aggregates & Gitti", include: ["gitti", "aggregate", "crushed", "20mm", "10mm", "stone"] },
  ],
  "sand & gitti": [
    { name: "Stone Dust", include: ["dust"] },
    { name: "Sand", include: ["sand", "balu", "morang", "morrum"] },
    { name: "Gitti", include: ["gitti", "aggregate", "crushed", "stone"] },
  ],
};

// The admin may also call "Sand & Gitti" by these names
for (const name of ["sand & aggregate", "sand & aggregates"]) {
  DEFAULT_SUBCATEGORIES[name] = DEFAULT_SUBCATEGORIES["sand & gitti"];
  SUBCATEGORY_RULES[name] = SUBCATEGORY_RULES["sand & gitti"];
}

export function inferSubCategoryName(categoryName, product) {
  const catKey = String(categoryName || "").toLowerCase().trim();
  const rules = SUBCATEGORY_RULES[catKey];
  if (!rules || !product) return "";

  const haystack = [product.name, product.type, product.grade, product.description]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (!haystack) return "";

  for (const rule of rules) {
    const hasInclude = rule.include.some((kw) => haystack.includes(kw));
    if (!hasInclude) continue;
    const hasExclude = (rule.exclude || []).some((ex) => haystack.includes(ex));
    if (!hasExclude) return rule.name;
  }
  return "";
}

export function getSubCategoriesForCategory(categoryName, subCategories = []) {
  const catKey = String(categoryName || "").toLowerCase().trim();
  const fromDb = (subCategories || [])
    .filter((sc) => sc && sc.isActive !== false && String(sc.categoryName || "").toLowerCase().trim() === catKey)
    .map((sc) => sc.name);

  if (fromDb.length > 0) return Array.from(new Set(fromDb));
  return DEFAULT_SUBCATEGORIES[catKey] || [];
}
