// What the admin's product form asks and suggests for each kind of material

export function detectCategoryType(categoryName = "") {
  const cat = (categoryName || "").toLowerCase().trim();
  if (cat.includes("cement") || cat.includes("concrete")) return "cement";
  if (cat.includes("paint") || cat.includes("color") || cat.includes("varnish")) return "paints";
  if (cat.includes("steel") || cat.includes("rebar") || cat.includes("tmt") || cat.includes("sariya") || cat.includes("iron")) return "steel";
  if (cat.includes("tile") || cat.includes("marble") || cat.includes("flooring") || cat.includes("granite")) return "tiles";
  if (cat.includes("pipe") || cat.includes("plumb") || cat.includes("fitting") || cat.includes("sanitary")) return "plumbing";
  if (cat.includes("electric") || cat.includes("electron") || cat.includes("wire") || cat.includes("light")) return "electrical";
  if (cat.includes("stone") || cat.includes("sand") || cat.includes("aggregate") || cat.includes("gitti") || cat.includes("morang") || cat.includes("balu")) return "aggregates";
  return "general";
}

const CATEGORY_SPECS = {
  cement: {
    categoryType: "cement",
    brandPresets: ["UltraTech", "Ambuja", "ACC", "Birla Gold", "Shree Cement", "Dalmia", "JK Super", "Bangur"],
    typeLabel: "Type",
    typePresets: ["PPC Cement", "OPC 53 Cement", "OPC 43 Cement", "White Cement", "Waterproof Cement", "Ready Mix Concrete"],
    gradeLabel: "Grade",
    gradePresets: ["PPC (IS 1489 Part 1)", "OPC 53 Grade", "OPC 43 Grade", "PSC (Slag Cement)", "Weather-Shield / Super"],
    unitPresets: ["50kg Bag", "25kg Bag", "1kg Pouch", "Bulk / Loose Ton"],
    defaultUnit: "50kg Bag",
    titlePlaceholder: "e.g. UltraTech Super PPC Cement",
  },
  paints: {
    categoryType: "paints",
    brandPresets: ["Asian Paints", "Berger", "Nerolac", "Dulux", "Birla Opus", "Indigo Paints", "JSW Paints"],
    typeLabel: "Kind of paint",
    typePresets: ["Interior Emulsion", "Exterior Weatherproof", "Waterproofing / Dampproof", "Wall Primer", "Gloss Enamel", "Distemper"],
    gradeLabel: "Finish",
    gradePresets: ["Matte / Smooth", "High Gloss", "Satin / Silk", "Rich Sheen", "Eggshell", "Metallic"],
    unitPresets: ["20 Litre Bucket", "10 Litre Bucket", "4 Litre Can", "1 Litre Can", "500ml Can"],
    defaultUnit: "20 Litre Bucket",
    titlePlaceholder: "e.g. Asian Paints Apex Ultima Exterior Emulsion",
    // The sizes a paint can come in
    availablePackSizes: ["1 Litre", "4 Litre", "10 Litre", "20 Litre Bucket"],
    kgMode: {
      brandPresets: ["Birla White", "JK WallMaxX", "Sakarni", "Asian Paints", "Birla Opus", "Berger"],
      typePresets: ["White Cement Wall Putty", "Acrylic Wall Putty", "Waterproof Putty", "White Cement"],
      unitPresets: ["40kg Bag", "20kg Bag", "10kg Bag", "5kg Pack", "1kg Pack"],
      defaultUnit: "40kg Bag",
      titlePlaceholder: "e.g. Birla White WallCare Putty (40kg Bag)",
    },
  },
  steel: {
    categoryType: "steel",
    brandPresets: ["Tata Tiscon", "Jindal Panther", "Sail", "Kamdhenu", "Shyam Steel", "Rungta Steel", "Electrosteel"],
    typeLabel: "Type",
    typePresets: ["TMT Rebar / Sariya", "Corrosion Resistant (CRS)", "Binding Wire", "Structural Steel", "MS Angle / Channel"],
    gradeLabel: "Grade",
    gradePresets: ["Fe 550D (High Ductility)", "Fe 500D (Earthquake Resistant)", "Fe 500", "Fe 600", "IS 1786"],
    unitPresets: ["Per Kg", "Per Piece (12m)", "Per Bundle", "Per Ton (MT)", "Per Quintal (100kg)"],
    defaultUnit: "Per Piece (12m)",
    titlePlaceholder: "e.g. Tata Tiscon 550D TMT Bar",
    // TMT bars are priced by thickness (docs/rules.md section 6); other steel uses the normal unit and price
    sizePricing: true,
  },
  tiles: {
    categoryType: "tiles",
    brandPresets: ["Kajaria", "Somany", "Nitco", "Orientbell", "Johnson Tiles", "Varmora", "Simpolo"],
    typeLabel: "Type",
    typePresets: ["Vitrified Floor Tiles", "Ceramic Wall Tiles", "Double Charge Vitrified", "Glazed Vitrified (GVT)", "Outdoor / Parking Tiles", "Step Tiles"],
    gradeLabel: "Finish",
    gradePresets: ["Glossy Polish", "High Gloss Mirror", "Matte / Satin", "Carving / Sugar", "Rustic / Anti-Skid"],
    unitPresets: ["Box (16 Sq. Ft. / 4 Pcs)", "Box (8 Sq. Ft.)", "Box (12 Sq. Ft.)", "Per Sq. Ft.", "Per Piece"],
    defaultUnit: "Box (16 Sq. Ft. / 4 Pcs)",
    titlePlaceholder: "e.g. Kajaria Vitrified Floor Tiles (2x2 ft)",
    tileSizes: ["2x2 ft (600x600mm)", "4x2 ft (1200x600mm)", "1x1 ft (300x300mm)", "2x1 ft (600x300mm)"],
  },
  plumbing: {
    categoryType: "plumbing",
    brandPresets: ["Astral", "Ashirvad", "Supreme", "Finolex", "Prince Pipes", "Apollo"],
    typeLabel: "Material",
    typePresets: ["CPVC (Hot & Cold)", "UPVC (Cold Water)", "PVC Conduit", "SWR (Drainage & Rain)", "Agricultural Pipe"],
    gradeLabel: "Class",
    gradePresets: ["SDR 11 (Class 1)", "SDR 13.5 (Class 2)", "Schedule 40", "Schedule 80", "Heavy Duty"],
    unitPresets: ["10 ft Pipe", "20 ft Pipe", "Bundle (5 Pcs)", "Per Piece / Fitting"],
    defaultUnit: "10 ft Pipe",
    titlePlaceholder: "e.g. Astral CPVC Pro Pipe 1 inch (10 ft)",
    pipeSizes: ["1/2 inch", "3/4 inch", "1 inch", "1.25 inch", "1.5 inch", "2 inch", "3 inch", "4 inch"],
  },
  aggregates: {
    categoryType: "aggregates",
    brandPresets: ["Sone River", "Ganga", "Dala (Sonbhadra)", "Local Quarry"],
    typeLabel: "Material",
    typePresets: ["River Sand (Balu)", "Morang (Red Sand)", "M-Sand (Concrete)", "M-Sand (Plaster)", "Filling Sand", "Gitti (Stone Aggregate)", "Stone Dust"],
    gradeLabel: "Grade",
    gradePresets: ["Concrete grade", "Plaster grade", "Filling grade", "Zone II", "Zone III"],
    unitPresets: ["CFT", "Per Piece", "Per 1000 Pieces"],
    defaultUnit: "CFT",
    titlePlaceholder: "e.g. Sone River Sand (Balu)",
    // Sand and gitti are sold loose by the CFT, with a rate per size where the material has sizes (docs/rules.md section 7)
    sizePricing: true,
    loosePricing: true,
  },
  adhesive: {
    categoryType: "adhesive",
    brandPresets: ["UltraTech", "Roff", "Laticrete", "Weber", "JK TileMaxX", "Birla White"],
    typeLabel: "Type",
    typePresets: ["Tile Adhesive (CT - Ceramic)", "Tile Adhesive (VT - Vitrified)", "Stone Adhesive (NT)", "Deformable Adhesive (Ultima)", "Epoxy Grout", "Tile Grout"],
    gradeLabel: "Grade",
    gradePresets: ["Type 1 (C1T)", "Type 2 (C2T)", "Type 3 (C2TE)", "Type 4 (C2TES1)", "Water-Resistant"],
    unitPresets: ["20kg Bag", "40kg Bag", "5kg Pack", "1kg Pack"],
    defaultUnit: "20kg Bag",
    titlePlaceholder: "e.g. UltraTech TILEFIXO NT Tile Adhesive (20kg Bag)",
  },
  electrical: {
    categoryType: "electrical",
    brandPresets: ["Polycab", "Havells", "Finolex", "Anchor", "Legrand", "KEI", "Philips", "Syska"],
    typeLabel: "Type",
    typePresets: ["FRLS Copper Wire", "PVC Conduit Pipe", "LED Bulb / Batten", "Exhaust / Ventilation", "Modular Switch", "MCB / RCCB"],
    gradeLabel: "Spec / Rating",
    gradePresets: ["1.5 sq.mm", "2.5 sq.mm", "25mm Heavy", "9W / 12W", "6 inch / 8 inch", "16A / 32A"],
    unitPresets: ["90m Coil", "Per Piece", "10 ft Pipe", "Box (10 Pcs)", "Box (20 Pcs)"],
    defaultUnit: "Per Piece",
    titlePlaceholder: "e.g. Polycab FRLS Copper Wire 1.5 sq.mm",
    itemSizes: ["1.5 sq.mm", "2.5 sq.mm", "20mm", "25mm", "9W", "12W", "6 inch", "8 inch"],
  },
  general: {
    categoryType: "general",
    brandPresets: [],
    typeLabel: "Type",
    typePresets: [],
    gradeLabel: "Grade",
    gradePresets: [],
    unitPresets: ["Piece", "Box", "Bag", "Set", "Pack"],
    defaultUnit: "Piece",
    titlePlaceholder: "e.g. Red brick, first class",
  },
};

export function getCategorySpec(categoryName = "", subCategoryName = "") {
  const sub = String(subCategoryName || "").toLowerCase();
  if (sub.includes("adhesive") || sub.includes("grout")) return CATEGORY_SPECS.adhesive;
  const base = CATEGORY_SPECS[detectCategoryType(categoryName)];
  if (base.categoryType !== "electrical") return base;
  if (sub.includes("wire") || sub.includes("cable")) {
    return {
      ...base,
      typePresets: ["FRLS Copper Wire", "FR Copper Wire", "Armoured Cable", "Submersible Cable"],
      gradePresets: ["0.75 sq.mm", "1.0 sq.mm", "1.5 sq.mm", "2.5 sq.mm", "4.0 sq.mm", "6.0 sq.mm"],
      itemSizes: ["0.75 sq.mm", "1.0 sq.mm", "1.5 sq.mm", "2.5 sq.mm", "4.0 sq.mm", "6.0 sq.mm"],
      unitPresets: ["90m Coil", "180m Coil", "Per Meter", "Per Roll"],
      defaultUnit: "90m Coil",
      titlePlaceholder: "e.g. Polycab FRLS Copper Wire 1.5 sq.mm",
    };
  }
  if (sub.includes("conduit") || sub.includes("pipe")) {
    return {
      ...base,
      typePresets: ["PVC Conduit Pipe", "Casing & Capping", "Flexible Conduit Pipe", "Conduit Bend / Elbow"],
      gradePresets: ["19mm Light", "20mm Medium", "25mm Heavy", "32mm Heavy", "40mm Heavy"],
      itemSizes: ["19mm", "20mm", "25mm", "32mm", "40mm"],
      unitPresets: ["10 ft Pipe", "Bundle (10 Pipes)", "Per Piece"],
      defaultUnit: "10 ft Pipe",
      titlePlaceholder: "e.g. Precision PVC Conduit Pipe 25mm",
    };
  }
  if (sub.includes("ventilation") || sub.includes("box")) {
    return {
      ...base,
      typePresets: ["Exhaust Fan", "Ventilation Box", "Modular Concealed Box", "Fan Box", "Junction Box"],
      gradePresets: ["6 inch", "8 inch", "9 inch", "10 inch", "12 inch"],
      itemSizes: ["6 inch", "8 inch", "9 inch", "10 inch", "12 inch"],
      unitPresets: ["Per Piece", "Box (10 Pcs)"],
      defaultUnit: "Per Piece",
      titlePlaceholder: "e.g. Havells Ventilation Exhaust Fan 8 inch",
    };
  }
  if (sub.includes("light") || sub.includes("fan")) {
    return {
      ...base,
      typePresets: ["LED Bulb", "LED Batten / Tube", "LED Panel Light", "Flood Light", "Ceiling Fan"],
      gradePresets: ["5W", "9W", "12W", "15W", "18W", "20W", "36W", "50W"],
      itemSizes: ["5W", "9W", "12W", "15W", "18W", "20W", "24W", "36W", "50W", "48 inch (1200mm)"],
      unitPresets: ["Per Piece", "Box (10 Pcs)", "Box (20 Pcs)"],
      defaultUnit: "Per Piece",
      titlePlaceholder: "e.g. Philips LED Bulb 9W",
    };
  }
  if (sub.includes("switch") || sub.includes("socket") || sub.includes("mcb")) {
    return {
      ...base,
      typePresets: ["Modular Switch", "Power Socket", "Fan Regulator", "MCB", "RCCB / Isolator"],
      gradePresets: ["6A", "10A", "16A", "20A", "25A", "32A", "63A"],
      itemSizes: ["6A", "10A", "16A", "20A", "25A", "32A", "63A"],
      unitPresets: ["Per Piece", "Box (10 Pcs)", "Box (20 Pcs)"],
      defaultUnit: "Per Piece",
      titlePlaceholder: "e.g. Anchor Roma Modular Switch 6A",
    };
  }
  return base;
}
