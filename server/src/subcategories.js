/**
 * Default SubCategory definitions and safe auto-backfill for existing products.
 */

const DEFAULT_SUBCATEGORIES = {
  paints: [
    "Interior",
    "Exterior",
    "Wall Putty",
    "Primer",
    "Enamel & Wood",
    "Waterproofing",
  ],
  cement: ["PPC", "OPC 53", "OPC 43", "White Cement", "Adhesive & Grout"],
  steel: ["TMT Bars", "Binding Wire", "Structural Steel", "MS Pipes"],
  plumbing: ["CPVC Pipes", "UPVC & SWR", "Water Tanks", "Taps & Valves"],
  electrical: ["Wires & Cables", "Conduit Pipes", "Switches & Sockets", "MCB & Distribution", "Lighting & Fans", "Ventilation & Boxes"],
  tiles: [
    "Floor Tiles",
    "Wall Tiles",
    "Decorative Tiles",
    "Elevation Tiles",
    "Parking & Outdoor",
    "Step Tiles",
    "Marble",
    "Granite",
    "Tile Adhesive & Grout",
  ],
  sanitary: [
    "WC & Commodes",
    "Wash Basins",
    "Kitchen Sinks",
    "Urinals",
    "Wall Mixer",
    "Angle Cock",
    "Bib Cock",
    "Pillar Cock",
    "Shower & Hand Shower",
    "Waste Coupling & Nipples",
    "Connection Pipe",
    "Bath Accessories",
  ],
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
    { name: "Adhesive & Grout", include: ["adhesive", "grout", "tilefixo", "tile fixo", "roff", "laticrete", "weber", "epoxy"] },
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
    { name: "Conduit Pipes", include: ["conduit", "pvc pipe", "casing", "capping", "20mm", "25mm"] },
    { name: "Ventilation & Boxes", include: ["ventilation", "exhaust", "fan box", "concealed box", "junction box", "modular box", "inch"] },
    { name: "Wires & Cables", include: ["wire", "cable", "frls", "copper", "polycab", "finolex"] },
    { name: "Switches & Sockets", include: ["switch", "socket", "modular", "plate", "regulator", "anchor", "legrand"] },
    { name: "MCB & Distribution", include: ["mcb", "rccb", "db", "distribution", "isolator", "breaker"] },
    { name: "Lighting & Fans", include: ["led", "bulb", "batten", "panel light", "fan", "flood"] },
  ],
  tiles: [
    { name: "Tile Adhesive & Grout", include: ["adhesive", "grout", "epoxy", "roff", "laticrete", "araldite", "m-seal"] },
    { name: "Granite", include: ["granite", "black galaxy", "lakha"] },
    { name: "Marble", include: ["marble", "makrana", "italian", "morwad"] },
    { name: "Decorative Tiles", include: ["decorative", "highlighter", "20x20"] },
    { name: "Elevation Tiles", include: ["elevation", "cladding", "front wall"] },
    { name: "Step Tiles", include: ["step tile", "stair", "riser"] },
    { name: "Parking & Outdoor", include: ["parking", "outdoor", "heavy duty", "paver"] },
    { name: "Wall Tiles", include: ["wall tile", "kitchen tile", "bathroom wall", "18x12"] },
    { name: "Floor Tiles", include: ["floor", "vitrified", "gvt", "pgvt", "2x2", "4x2", "64x32", "6x4"] },
  ],
  sanitary: [
    { name: "Wall Mixer", include: ["wall mixer", "mixer"] },
    { name: "Angle Cock", include: ["angle cock", "angle valve"] },
    { name: "Bib Cock", include: ["bib cock", "bib tap"] },
    { name: "Pillar Cock", include: ["pillar cock", "pillar tap"] },
    { name: "Shower & Hand Shower", include: ["shower", "hand shower", "overhead"] },
    { name: "Waste Coupling & Nipples", include: ["waste coupling", "cp nipple", "nipple", "extension"] },
    { name: "Connection Pipe", include: ["connection pipe", "flexible pipe", "braided"] },
    { name: "Kitchen Sinks", include: ["sink", "stainless steel sink"] },
    { name: "Wash Basins", include: ["basin", "vanity", "pedestal"] },
    { name: "Urinals", include: ["urinal"] },
    { name: "WC & Commodes", include: ["commode", "wc", "toilet", "ewc", "cistern", "seat", "wall-hung", "one-piece", "two-piece"] },
    { name: "Bath Accessories", include: ["towel", "mirror", "soap", "health faucet", "jet spray", "shelf"] },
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

function normalizeCatKey(categoryName) {
  return String(categoryName || "").toLowerCase().trim();
}

function inferSubCategoryName(categoryName, product) {
  const catKey = normalizeCatKey(categoryName);
  const rules = SUBCATEGORY_RULES[catKey];
  if (!rules || !product) return null;

  const haystack = [product.name, product.type, product.grade, product.description]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (!haystack) return null;

  for (const rule of rules) {
    const hasInclude = rule.include.some((kw) => haystack.includes(kw));
    if (!hasInclude) continue;
    const hasExclude = (rule.exclude || []).some((ex) => haystack.includes(ex));
    if (!hasExclude) return rule.name;
  }
  return null;
}

/**
 * Idempotently ensures the sub_categories table and nullable subCategoryId/Name
 * columns exist on product_masters and vendor_products without touching existing data.
 */
async function ensureSubCategorySchema(prisma) {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "sub_categories" (
      "id" TEXT NOT NULL,
      "name" TEXT NOT NULL,
      "categoryId" TEXT NOT NULL,
      "isActive" BOOLEAN NOT NULL DEFAULT true,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "sub_categories_pkey" PRIMARY KEY ("id")
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "sub_categories_categoryId_idx" ON "sub_categories"("categoryId")
  `);
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "sub_categories_categoryId_name_key" ON "sub_categories"("categoryId", "name")
  `);
  await prisma.$executeRawUnsafe(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'sub_categories_categoryId_fkey'
      ) THEN
        ALTER TABLE "sub_categories"
          ADD CONSTRAINT "sub_categories_categoryId_fkey"
          FOREIGN KEY ("categoryId") REFERENCES "categories"("id")
          ON DELETE CASCADE ON UPDATE CASCADE;
      END IF;
    END $$;
  `);
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "product_masters"
      ADD COLUMN IF NOT EXISTS "subCategoryId" TEXT,
      ADD COLUMN IF NOT EXISTS "subCategoryName" TEXT
  `);
  await prisma.$executeRawUnsafe(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'product_masters_subCategoryId_fkey'
      ) THEN
        ALTER TABLE "product_masters"
          ADD CONSTRAINT "product_masters_subCategoryId_fkey"
          FOREIGN KEY ("subCategoryId") REFERENCES "sub_categories"("id")
          ON DELETE SET NULL ON UPDATE CASCADE;
      END IF;
    END $$;
  `);
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "vendor_products"
      ADD COLUMN IF NOT EXISTS "subCategoryId" TEXT,
      ADD COLUMN IF NOT EXISTS "subCategoryName" TEXT
  `);
}

/**
 * Ensures default SubCategory rows exist for all categories, then safely
 * backfills any ProductMaster & VendorProduct rows missing subCategoryId/Name.
 */
async function ensureSubCategoriesAndBackfill(prisma) {
  await ensureSubCategorySchema(prisma);

  let createdSubCategories = 0;
  let backfilledMasters = 0;
  let syncedListings = 0;

  const categories = await prisma.category.findMany({
    include: { subCategories: true },
  });

  const subCatLookup = new Map();

  for (const cat of categories) {
    const existingList = cat.subCategories || [];
    for (const sc of existingList) {
      subCatLookup.set(`${cat.id}:${sc.name.toLowerCase()}`, sc);
    }

    const defaults = DEFAULT_SUBCATEGORIES[normalizeCatKey(cat.name)] || [];
    for (const defName of defaults) {
      const key = `${cat.id}:${defName.toLowerCase()}`;
      if (!subCatLookup.has(key)) {
        const created = await prisma.subCategory
          .create({
            data: { name: defName, categoryId: cat.id, isActive: true },
          })
          .catch(() => null);
        if (created) {
          subCatLookup.set(key, created);
          createdSubCategories += 1;
        }
      }
    }
  }

  // Backfill ProductMaster rows without a subCategoryId
  const masters = await prisma.productMaster.findMany({
    where: { subCategoryId: null },
    include: { category: true },
  });

  for (const mp of masters) {
    const inferredName = inferSubCategoryName(mp.category?.name, mp);
    if (!inferredName) continue;

    const matchedSub = subCatLookup.get(`${mp.categoryId}:${inferredName.toLowerCase()}`);
    if (!matchedSub) continue;

    await prisma.productMaster.update({
      where: { id: mp.id },
      data: {
        subCategoryId: matchedSub.id,
        subCategoryName: matchedSub.name,
      },
    });
    backfilledMasters += 1;

    const res = await prisma.vendorProduct.updateMany({
      where: { masterProductId: mp.id, subCategoryId: null },
      data: {
        subCategoryId: matchedSub.id,
        subCategoryName: matchedSub.name,
      },
    });
    syncedListings += res.count || 0;
  }

  // Sync any VendorProduct rows that still lack subCategoryId from their masterProduct
  const orphanListings = await prisma.vendorProduct.findMany({
    where: { subCategoryId: null },
    select: {
      id: true,
      masterProduct: { select: { subCategoryId: true, subCategoryName: true } },
    },
  });

  for (const vp of orphanListings) {
    if (vp.masterProduct?.subCategoryId) {
      await prisma.vendorProduct.update({
        where: { id: vp.id },
        data: {
          subCategoryId: vp.masterProduct.subCategoryId,
          subCategoryName: vp.masterProduct.subCategoryName,
        },
      });
      syncedListings += 1;
    }
  }

  return { createdSubCategories, backfilledMasters, syncedListings };
}

module.exports = {
  DEFAULT_SUBCATEGORIES,
  inferSubCategoryName,
  ensureSubCategoriesAndBackfill,
};

