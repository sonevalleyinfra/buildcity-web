// What the admin's product form asks and suggests for each kind of material

export function detectCategoryType(categoryName = "") {
  const cat = (categoryName || "").toLowerCase().trim();
  if (cat.includes("cement") || cat.includes("concrete")) return "cement";
  if (cat.includes("paint") || cat.includes("color") || cat.includes("varnish")) return "paints";
  if (cat.includes("steel") || cat.includes("rebar") || cat.includes("tmt") || cat.includes("sariya") || cat.includes("iron")) return "steel";
  if (cat.includes("tile") || cat.includes("marble") || cat.includes("granite") || cat.includes("flooring")) return "tiles";
  if (cat.includes("sanitary") || cat.includes("faucet") || cat.includes("nal") || cat.includes("bath")) return "sanitary";
  if (cat.includes("pipe") || cat.includes("plumb") || cat.includes("fitting")) return "plumbing";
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
    brandPresets: ["RAK", "AGL", "Kajaria", "Somany", "Nitco", "Orientbell", "Johnson", "Varmora", "Simpolo"],
    typeLabel: "Type",
    typePresets: ["Vitrified Floor Tiles", "Ceramic Wall Tiles", "Decorative Tiles", "Elevation Tiles", "Double Charge Vitrified", "Glazed Vitrified (GVT)", "Outdoor / Parking Tiles", "Step Tiles"],
    gradeLabel: "Finish",
    gradePresets: ["Glossy Polish", "High Gloss Mirror", "Matte / Satin", "Carving / Sugar", "Rustic / Anti-Skid"],
    unitPresets: ["Per Box", "Per Sq. Ft.", "Per Piece"],
    defaultUnit: "Per Box",
    titlePlaceholder: "e.g. Kajaria Vitrified Floor Tiles 2x2 ft",
    tileSizes: ["18x12 inch", "2x1 ft", "2x2 ft", "4x2 ft", "64x32 inch", "6x4 ft", "20x20 cm"],
    tileBoxFields: true,
  },
  stone: {
    categoryType: "stone",
    brandPresets: ["South Granite", "Rajasthan Granite", "Makrana Marble", "Morwad Marble", "Italian Marble", "Kishangarh"],
    typeLabel: "Colour / Name",
    typePresets: ["Black Galaxy", "Lakha Red", "Z Black", "P White", "Makrana White", "Katni Marble", "Green Marble"],
    gradeLabel: "Origin",
    gradePresets: ["South", "Rajasthan", "Italian / Imported", "Gujarat"],
    unitPresets: ["Per Sq. Ft.", "Per Piece"],
    defaultUnit: "Per Sq. Ft.",
    titlePlaceholder: "e.g. Black Galaxy South Granite Slab",
    tileSizes: ["10x3 ft", "8x3 ft", "6x3 ft", "Custom Slab"],
    thicknessField: true,
  },
  sanitary: {
    categoryType: "sanitary",
    brandPresets: ["Ess Ess", "Asian Paints Bathsense", "Hindware", "Cera", "Parryware", "Jaquar", "VitrA", "Samrat"],
    typeLabel: "Type",
    typePresets: [
      "Wall-Hung WC",
      "One-Piece",
      "Two-Piece",
      "EWC",
      "Concealed Cistern",
      "Bottle Trap",
      "Pedestal Basin",
      "Counter Basin",
      "Wall Basin",
      "Corner Basin",
      "Kitchen Sink",
      "Urinal",
    ],
    gradeLabel: "Colour",
    gradePresets: ["White", "Ivory", "Black", "Matte Grey"],
    unitPresets: ["Per Piece", "Per Set", "Per Pair"],
    defaultUnit: "Per Piece",
    titlePlaceholder: "e.g. Hindware One-Piece Western Commode",
    itemSizes: ["Standard", "Compact", "180mm", "220mm", "250mm", "300mm", "18x14 inch", "24x18 inch", "36x18 inch"],
    sanitarywareFields: true,
  },
  plumbing: {
    categoryType: "plumbing",
    brandPresets: ["Astral", "Ashirvad", "Supreme", "Finolex", "Prince Pipes", "Apollo", "VIP"],
    typeLabel: "Type / Material",
    typePresets: [
      "CPVC (Hot & Cold)",
      "UPVC (Cold Water)",
      "SWR (Drainage & Rain)",
      "Elbow 90° / 45°",
      "Tee / Reducer Tee",
      "Coupler / Union",
      "Adapter (MABT/MAPT/FABT/FAPT)",
      "End Cap / Plug",
      "Ball Valve",
      "Pipe Clamp / Tank Nipple",
      "CPVC / PVC Solvent",
      "Overhead Water Tank",
    ],
    gradeLabel: "Class",
    gradePresets: ["SDR 11 (Class 1)", "SDR 13.5 (Class 2)", "PN15", "Schedule 40", "Schedule 80", "Heavy Duty"],
    unitPresets: ["10 ft Pipe", "20 ft Pipe", "5m Pipe", "Bundle (5 Pcs)", "Per Piece / Fitting", "Per Meter", "Bottle", "Pack"],
    defaultUnit: "10 ft Pipe",
    titlePlaceholder: "e.g. Ashirvad Flowguard Plus CPVC Pipe 1 inch",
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
    brandPresets: ["MYK Laticrete", "Roff", "UltraTech", "Weber", "Araldite", "M-Seal"],
    typeLabel: "Type",
    typePresets: ["Tile Adhesive (CT - Ceramic)", "Tile Adhesive (VT - Vitrified)", "Stone Adhesive (NT)", "Deformable Adhesive (Ultima)", "Epoxy Grout", "Tile Grout"],
    gradeLabel: "Grade",
    gradePresets: ["305", "307", "315", "325", "335", "Type 1 (C1T)", "Type 2 (C2T)", "Type 3 (C2TE)"],
    availableGrades: ["305", "307", "315", "325", "335", "Type 1 (C1T)", "Type 2 (C2T)", "Type 3 (C2TE)"],
    unitPresets: ["20kg Bag", "5kg", "1kg", "500g", "250g", "100g", "50g", "25g", "Per Piece"],
    defaultUnit: "20kg Bag",
    titlePlaceholder: "e.g. MYK Laticrete 305 Tile Adhesive (20kg Bag)",
  },
  electrical: {
    categoryType: "electrical",
    brandPresets: ["Polycab", "Havells", "Finolex", "Anchor", "Legrand", "KEI", "Philips", "Syska"],
    typeLabel: "Type",
    typePresets: ["FRLS Copper Wire", "PVC Conduit Pipe", "LED Bulb / Batten", "Exhaust / Ventilation", "Modular Switch", "MCB / RCCB"],
    gradeLabel: "Spec / Rating",
    gradePresets: ["1.5 sq.mm", "2.5 sq.mm", "25mm Heavy", "9W / 12W", "6 inch / 8 inch", "16A / 32A"],
    variantLegend: "Ratings / sizes this product comes in (each gets its own shop rate)",
    availableGrades: ["6A", "16A", "32A", "1.5 sq.mm", "2.5 sq.mm", "9W", "12W", "25mm", "6 inch", "8 inch"],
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
  if (sub.includes("granite") || sub.includes("marble")) return CATEGORY_SPECS.stone;
  const base = CATEGORY_SPECS[detectCategoryType(categoryName)];
  if (base.categoryType === "sanitary") {
    const isFaucet = ["mixer", "cock", "shower", "diverter", "coupling", "nipple", "connection", "accessories", "nal", "faucet", "towel", "soap", "robe", "tissue"].some((kw) => sub.includes(kw));
    if (isFaucet) {
      return {
        ...base,
        brandPresets: ["Ess Ess", "Asian Paints", "Jaquar", "Hindware", "Cera", "Parryware", "Luxuria"],
        typeLabel: "Type",
        typePresets: [
          "Wall Mixer",
          "Basin Mixer",
          "Angle Cock / Valve",
          "Bib Cock",
          "Pillar Cock",
          "Stop Cock / Flush Cock",
          "Concealed Stop Cock",
          "Concealed Diverter Body",
          "Exposed Diverter Kit",
          "Overhead Shower",
          "Hand Shower",
          "Health Faucet / Jet Spray",
          "Waste Coupling / CP Nipple",
          "Connection Pipe",
          "Towel Rail / Ring",
          "Soap Dish / Robe Hook / Tissue Holder",
        ],
        gradeLabel: "Finish / Colour",
        gradePresets: ["Chrome", "White", "Black", "Gold", "Matt"],
        itemSizes: ["15mm", "1/2 inch", "1 inch", "1.5 inch", "2 inch", "600mm"],
        unitPresets: ["Per Piece", "Per Set", "Per Pair"],
        defaultUnit: "Per Piece",
        sanitarywareFields: false,
        faucetFields: true,
        titlePlaceholder: "e.g. Jaquar Continental Wall Mixer 15mm Chrome",
      };
    }
    return base;
  }
  if (base.categoryType !== "electrical") return base;
  if (sub.includes("wire") || sub.includes("cable")) {
    const wireSizes = ["0.5 sq.mm", "0.75 sq.mm", "1.0 sq.mm", "1.5 sq.mm", "2.5 sq.mm", "4.0 sq.mm", "6.0 sq.mm", "10 sq.mm", "16 sq.mm"];
    return {
      ...base,
      typePresets: ["Single Core FR Wire", "FR-LSH & Low Smoke Wire", "Multi Core Flexible Cable", "Armoured Cable", "Submersible Cable"],
      gradePresets: wireSizes,
      variantLegend: "Wire / cable sizes in sq.mm (pick 1 or more; each gets its own shop rate)",
      availableGrades: wireSizes,
      itemSizes: wireSizes,
      unitPresets: ["90m Coil", "180m Coil", "100m Coil", "200m Coil", "300m Coil", "Per Meter", "Per Roll"],
      defaultUnit: "90m Coil",
      wireFields: true,
      titlePlaceholder: "e.g. Polycab Optima+ FR Wire 1.5 sq.mm (90m Coil)",
    };
  }
  if (sub.includes("conduit") || sub.includes("pipe")) {
    return {
      ...base,
      typePresets: ["PVC Conduit Pipe", "Bend HMS Heavy", "Collar HMS Heavy", "Flexible Conduit Roll", "Casing & Capping", "Bar Saddle", "Junction Box", "Fan Box", "Spot Light Box", "PVC Solvent", "Insulation Tape", "Cable Tie"],
      gradePresets: ["19mm Light", "20mm Medium", "25mm Heavy", "32mm Heavy", "40mm Heavy"],
      variantLegend: "Pipe sizes this product comes in (each gets its own shop rate)",
      availableGrades: ["19mm", "20mm", "25mm", "32mm", "40mm"],
      itemSizes: ["19mm", "20mm", "25mm", "32mm", "40mm"],
      unitPresets: ["10 ft Pipe", "3m Pipe", "25m Roll", "Bundle (10 Pipes)", "250ml Bottle", "100 Nos Pack", "Per Piece"],
      defaultUnit: "10 ft Pipe",
      titlePlaceholder: "e.g. VIP FRLS Conduit Pipe 25mm",
    };
  }
  if (sub.includes("ventilation") || sub.includes("box")) {
    return {
      ...base,
      typePresets: ["Exhaust Fan", "Ventilation Box", "Modular Concealed Box", "Fan Box", "Junction Box"],
      gradePresets: ["6 inch", "8 inch", "9 inch", "10 inch", "12 inch", "15 inch"],
      variantLegend: "Sizes in inch this product comes in (each gets its own shop rate)",
      availableGrades: ["6 inch", "8 inch", "9 inch", "10 inch", "12 inch", "15 inch"],
      itemSizes: ["6 inch", "8 inch", "9 inch", "10 inch", "12 inch", "15 inch"],
      unitPresets: ["Per Piece", "Box (10 Pcs)"],
      defaultUnit: "Per Piece",
      titlePlaceholder: "e.g. Havells Ventilation Exhaust Fan 8 inch",
    };
  }
  if (sub.includes("light") || sub.includes("fan")) {
    const fanOnly = sub.includes("fan") && !sub.includes("light");
    const fanMm = ["600mm", "900mm", "1050mm", "1200mm", "1400mm"];
    const watts = ["5W", "9W", "12W", "15W", "18W", "20W", "24W", "35W", "36W", "50W"];
    return {
      ...base,
      typePresets: fanOnly
        ? ["BLDC Ceiling Fan", "Ceiling Fan", "Wall Fan", "Pedestal Fan", "Exhaust Fan"]
        : ["LED Bulb", "LED Batten / Tube", "Surface LED Panel", "Recessed LED Panel", "LED Downlight", "COB Spotlight", "Strip Light", "Rope Light", "LED Driver", "BLDC Ceiling Fan", "Ceiling Fan"],
      gradePresets: fanOnly ? [...fanMm, "35W BLDC", "50W"] : [...watts, ...fanMm],
      variantLegend: fanOnly
        ? "Fan sweep sizes in mm (pick 1 or more; each gets its own shop rate)"
        : "Wattages / Fan mm sizes (pick 1 or more; each gets its own shop rate)",
      availableGrades: fanOnly ? [...fanMm, "35W", "50W"] : [...watts, ...fanMm],
      itemSizes: fanOnly ? fanMm : [...watts, ...fanMm],
      unitPresets: fanOnly ? ["Per Piece", "Box (2 Pcs)"] : ["Per Piece", "5m Roll", "50m Roll", "Box (10 Pcs)", "Box (20 Pcs)"],
      defaultUnit: "Per Piece",
      lightingFields: true,
      titlePlaceholder: fanOnly ? "e.g. Atomberg Renesa BLDC Ceiling Fan 1200mm" : "e.g. Philips Full Glow LED Surface Panel 12W",
    };
  }
  if (sub.includes("mcb") || sub.includes("distribution")) {
    return {
      ...base,
      typePresets: ["MCB", "Mini MCB", "RCCB", "SPN DB Double Door", "TPN DB Double Door", "Isolator", "MCB Box"],
      gradePresets: ["6A", "10A", "16A", "20A", "25A", "32A", "40A", "63A"],
      variantLegend: "Ampere / Module options this product comes in (each gets its own shop rate)",
      availableGrades: ["6A", "10A", "16A", "20A", "25A", "32A", "40A", "63A"],
      itemSizes: ["6A", "10A", "16A", "20A", "25A", "32A", "40A", "63A", "1M", "2M"],
      unitPresets: ["Per Piece", "Box (10 Pcs)"],
      defaultUnit: "Per Piece",
      mcbFields: true,
      titlePlaceholder: "e.g. Havells C-Curve MCB 16A",
    };
  }
  if (sub.includes("switch") || sub.includes("socket")) {
    return {
      ...base,
      typePresets: [
        "Modular Switch",
        "1 Way Switch",
        "2 Way Switch",
        "Mini MCB",
        "Indicator",
        "Bell Push",
        "DP Switch with Indicator",
        "3 Pin Socket",
        "6A/16A Combo Socket",
        "Fan Regulator",
        "Blank Plate",
        "Plate with Frame",
        "GI Metal Back Box",
        "PVC Surface Box",
        "Ceiling Plate / Chakka",
        "Fan Cover Cap",
      ],
      gradePresets: ["6A", "10A", "16A", "20A", "25A", "32A", "100W", "1 Way", "2 Way"],
      variantLegend: "Ampere / Way / Module options (pick 1 or more; each gets its own shop rate)",
      availableGrades: ["6A", "10A", "16A", "20A", "25A", "32A", "100W", "1 Way", "2 Way", "6A 1 Way", "6A 2 Way", "16A 1 Way", "16A 2 Way"],
      itemSizes: ["6A", "10A", "16A", "20A", "25A", "32A", "100W", "1M", "2M", "3M", "4M", "6M", "8M Long", "8M Sqr", "12M", "16M", "18M"],
      unitPresets: ["Per Piece", "Pack of 2", "Box (10 Pcs)", "Box (20 Pcs)"],
      defaultUnit: "Per Piece",
      modularFields: true,
      titlePlaceholder: "e.g. Anchor Roma Modular Switch 6A 1M 1 Way White",
    };
  }
  return base;
}
