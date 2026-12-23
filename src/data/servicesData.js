export const constructionServices = [
  {
    id: "construction",
    name: "Construction Services",
    shortName: "Construction",
    subtitle: "House & Building",
    tag: "With & Without Product",
    cardBg: "#EFF6FF",
    bg: "#EFF6FF",
    bgColor: "#034EA2",
    icon: "🏡",
    subServices: ["House Construction", "Building Construction", "Renovation", "Home Extension"],
    withMaterialRate: 1550, // per sq.ft
    withoutMaterialRate: 240, // per sq.ft
    unit: "sq.ft",
    minArea: 500,
    defaultArea: 1000,
    withMaterialTitle: "With Material (Turnkey Package)",
    withMaterialDesc: "All foundation-to-finish raw materials (UltraTech/Ambuja Cement, TMT Steel, Bricks, Sand, Gitti) + verified contractor & site supervision.",
    withoutMaterialTitle: "Without Product (Labour Rate Only)",
    withoutMaterialDesc: "You buy products on BuildCity store; verified civil contractors & mistries work on fixed per-sq.ft labour rates.",
    highlightsWith: [
      "Branded Cement (UltraTech/Ambuja) & TMT Steel (Tata/Jindal)",
      "Dedicated Site Supervisor & Milestone Quality Testing",
      "Full Architectural & Structural Drawing Support",
      "10-Year Structural Strength Warranty"
    ],
    highlightsWithout: [
      "Experienced Civil Contractors & Mistries",
      "Daily Workmanship Log & Supervision",
      "Fixed sq.ft Labour Rates with No Hidden Charges",
      "Laser Level & Modern Compaction Machinery"
    ]
  },
  {
    id: "architect",
    name: "Engineer & Architect Services",
    shortName: "Architect",
    subtitle: "Map, Design & 3D",
    tag: "With & Without Product",
    cardBg: "#FAF5FF",
    bg: "#FAF5FF",
    bgColor: "#9333EA",
    icon: "👷‍♂️",
    subServices: ["Civil Engineer", "Architect", "Structural Engineer", "Site Supervisor", "Building Map Design"],
    withMaterialRate: 45, // Full plan + 3D + visits
    withoutMaterialRate: 18, // 2D map design only
    unit: "sq.ft",
    minArea: 500,
    defaultArea: 1200,
    withMaterialTitle: "Full Engineering Package (Map + 3D + Site Visits)",
    withMaterialDesc: "2D Floor Plan, 3D Elevation, Structural Drawing, Soil Test Report & Certified Engineer Site Visits during key milestones.",
    withoutMaterialTitle: "Architectural Design Only (Map & 2D/3D)",
    withoutMaterialDesc: "Custom vastu-compliant 2D House Map, municipal sanction drawings & 3D exterior front elevation rendering.",
    highlightsWith: [
      "Vastu-Compliant 2D Floor Plan & Furniture Layout",
      "Photo-realistic 3D Front Elevation",
      "Column, Beam & Footing Structural Drawings",
      "Civil Engineer Physical Visits During Slab Casting"
    ],
    highlightsWithout: [
      "AutoCAD Detailed 2D Architecture Map",
      "Municipal / Development Authority Sanction Layout",
      "Unlimited Revisions Until Floor Plan Approval",
      "Delivered in High-Resolution PDF & DWG Format"
    ]
  },
  {
    id: "painting",
    name: "Painting Services",
    shortName: "Painting",
    subtitle: "Interior & Exterior",
    tag: "With & Without Product",
    cardBg: "#F0FDF4",
    bg: "#F0FDF4",
    bgColor: "#059669",
    icon: "🎨",
    subServices: ["Interior Painting", "Exterior Painting", "Texture Painting", "Wall Putty"],
    withMaterialRate: 35,
    withoutMaterialRate: 12,
    unit: "sq.ft",
    minArea: 500,
    defaultArea: 1500,
    withMaterialTitle: "With Material (Paint + Putty Included)",
    withMaterialDesc: "Asian Paints / Berger Royale, Birla White Putty, Primer, roller tools & 3-coat finish with machine sanding.",
    withoutMaterialTitle: "Without Material (Painter Labour Only)",
    withoutMaterialDesc: "Customer provides paint; experienced painter team works on fixed per-sq.ft labour rate with complete surface prep.",
    highlightsWith: [
      "Birla White Wall Care Putty (2 Coats)",
      "Asian Paints Royale (Interior) / Apex Ultima (Exterior)",
      "Dust-Free Mechanical Sanding Machine Polish",
      "Floor Masking & Clean Site Handover"
    ],
    highlightsWithout: [
      "Skilled Painters with Complete Tools & Rollers",
      "Surface Cracking & Seepage Repair Labour",
      "Smooth Putty Sanding & Prime Base",
      "Uniform Finish with Zero Lap Marks"
    ]
  },
  {
    id: "electrical",
    name: "Electrical Services",
    shortName: "Electrical",
    subtitle: "Wiring & Fitting",
    tag: "With & Without Product",
    cardBg: "#FFFBEB",
    bg: "#FFFBEB",
    bgColor: "#F59E0B",
    icon: "⚡",
    subServices: ["Wiring", "Lighting", "Switchboard", "Inverter", "Solar Installation"],
    withMaterialRate: 195,
    withoutMaterialRate: 40,
    unit: "sq.ft",
    minArea: 300,
    defaultArea: 800,
    withMaterialTitle: "With Material (Wires, Switches & Conduit)",
    withMaterialDesc: "Havells / Polycab FR copper wires, Anchor modular switches, distribution board, conduit pipes & earthing kit.",
    withoutMaterialTitle: "Without Material (Electrician Labour Only)",
    withoutMaterialDesc: "Certified technicians for wall grooving, pipe laying, wire pulling & switchboard installation on labour rate.",
    highlightsWith: [
      "Havells / Polycab Flame Retardant (FR) Copper Wires",
      "Legrand / Anchor Modular Switch Plates & MCB Box",
      "Dedicated Earthing & Load Balancing Setup",
      "Conduit Pipe Concealed Wall Fitting"
    ],
    highlightsWithout: [
      "Certified Electricians with Safety Tools",
      "Chipping, Wall Grooving & Pipe Laying",
      "Switchboard Wiring & Inverter Connection",
      "Fixed Transparent Per-Point / Per-Sq.ft Rates"
    ]
  },
  {
    id: "plumbing",
    name: "Plumbing Services",
    shortName: "Plumbing",
    subtitle: "Pipes & Sanitary",
    tag: "With & Without Product",
    cardBg: "#ECFEFF",
    bg: "#ECFEFF",
    bgColor: "#0284C7",
    icon: "🔧",
    subServices: ["Pipe Fitting", "Bathroom Fitting", "Water Tank", "Drainage", "Leakage Repair"],
    withMaterialRate: 180,
    withoutMaterialRate: 45,
    unit: "sq.ft",
    minArea: 300,
    defaultArea: 800,
    withMaterialTitle: "With Material (Pipes & Fittings Included)",
    withMaterialDesc: "Astral / Supreme CPVC & UPVC pipes, brass valves, Sintex overhead tank connection & sanitary fixtures.",
    withoutMaterialTitle: "Without Material (Plumber Labour Only)",
    withoutMaterialDesc: "Master plumbers for concealed wall piping, tank installation, drainage lines & bathroom fittings on labour rate.",
    highlightsWith: [
      "Astral / Supreme Heavy Gauge CPVC & UPVC Pipes",
      "Pressure-Tested Leak-Proof Concealed Lines",
      "Overhead Water Tank & Booster Pump Connection",
      "Sanitary Fixture & Diverter Fitting"
    ],
    highlightsWithout: [
      "Certified Master Plumbers",
      "Concealed Grooving & Core Cutting Labour",
      "Sewer & Drainage Line Fitting",
      "Zero Leakage Guarantee"
    ]
  },
  {
    id: "concrete",
    name: "Cement & Concrete Services",
    shortName: "Concrete",
    subtitle: "RCC & Slab Casting",
    tag: "With & Without Product",
    cardBg: "#FFF7ED",
    bg: "#FFF7ED",
    bgColor: "#DC2626",
    icon: "🧱",
    subServices: ["RCC Work", "Slab Casting", "Concrete Work", "Plastering"],
    withMaterialRate: 480,
    withoutMaterialRate: 65,
    unit: "sq.ft",
    minArea: 400,
    defaultArea: 1000,
    withMaterialTitle: "With Material (Cement, Sand, Gitti & Shuttering)",
    withMaterialDesc: "UltraTech Cement, coarse river sand, graded blue metal aggregates, modern vibrator machine & steel shuttering included.",
    withoutMaterialTitle: "Without Material (Slab & Mistry Labour Only)",
    withoutMaterialDesc: "Experienced slab casting team and plaster mistries with mixer machine and leveling tools on per-sq.ft labour rate.",
    highlightsWith: [
      "UltraTech / Ambuja 53 Grade High-Strength Cement",
      "Double Washed Coarse Sand & 20mm Blue Metal Gitti",
      "Steel Plate Shuttering & Mechanical Vibrator Compaction",
      "Smooth 12mm / 15mm Interior & Exterior Wall Plaster"
    ],
    highlightsWithout: [
      "Certified RCC Mistry Gang with Concrete Mixer",
      "Laser Level Shuttering & Beam Prop Alignment",
      "Slab Casting Finishing & Curing Water Ponding",
      "Smooth Sponge & Sand-Face Plaster Workmanship"
    ]
  },
  {
    id: "flooring",
    name: "Flooring Services",
    shortName: "Flooring",
    subtitle: "Tiles & Granite",
    tag: "With & Without Product",
    cardBg: "#FFF1F2",
    bg: "#FFF1F2",
    bgColor: "#EA580C",
    icon: "🪟",
    subServices: ["Tiles", "Marble", "Granite", "Kota Stone", "Floor Polishing"],
    withMaterialRate: 145,
    withoutMaterialRate: 35,
    unit: "sq.ft",
    minArea: 300,
    defaultArea: 800,
    withMaterialTitle: "With Material (Tiles/Granite + Adhesive)",
    withMaterialDesc: "Kajaria/Somany vitrified tiles, Black Galaxy granite, chemical adhesive, spacer joints & epoxy grouting.",
    withoutMaterialTitle: "Without Material (Tile Mistry Labour Only)",
    withoutMaterialDesc: "Expert tile & marble mistries for laser-level floor laying, 45-degree chamfering & diamond mirror polishing.",
    highlightsWith: [
      "Kajaria / Somany GVT Vitrified Tiles (4x2 or 2x2)",
      "Roff / Laticrete Polymer Tile Adhesive & Epoxy Grout",
      "Black Galaxy Granite Countertops with Moulding",
      "Laser Level Precision & Flawless Alignment"
    ],
    highlightsWithout: [
      "Master Tile Mistries with Water Level & Laser Tools",
      "Diagonal, Spacer & Paper-Joint Laying Expert",
      "Granite Chamfering & Edge Polishing Labour",
      "Diamond Floor Polishing & Wax Finishing"
    ]
  },
  {
    id: "waterproofing",
    name: "Waterproofing Services",
    shortName: "Waterproofing",
    subtitle: "Roof & Basement",
    tag: "With & Without Product",
    cardBg: "#F0F9FF",
    bg: "#F0F9FF",
    bgColor: "#0369A1",
    icon: "💧",
    subServices: ["Roof", "Terrace", "Bathroom", "Basement Waterproofing"],
    withMaterialRate: 65,
    withoutMaterialRate: 20,
    unit: "sq.ft",
    minArea: 300,
    defaultArea: 1000,
    withMaterialTitle: "With Material (Chemicals & Membrane Included)",
    withMaterialDesc: "Dr. Fixit / Fosroc polymer coatings, fiberglass mesh reinforcement, crystalline basement barrier & 5-year leak-proof warranty.",
    withoutMaterialTitle: "Without Material (Waterproofing Labour Only)",
    withoutMaterialDesc: "Trained chemical application specialists for crack filling, surface grinding & 3-layer elastomeric coating application.",
    highlightsWith: [
      "Dr. Fixit Newcoat / Raincoat Heavy Elastomeric Coating",
      "Fiberglass Non-Woven Mesh Crack Reinforcement",
      "Crystalline Injection Grouting for Basement & Sunken Area",
      "5-Year Leakage Free Performance Guarantee"
    ],
    highlightsWithout: [
      "Specialized Waterproofing Applicator Team",
      "High-Pressure Surface Washing & Chemical Grinding",
      "Corner Coving & Pipe Collar Sealing Labour",
      "Multi-Coat Primer, Base & Top Layer Application"
    ]
  }
];

export const getServiceById = (id) => {
  return constructionServices.find((s) => s.id === id) || constructionServices[0];
};

export const varanasiServiceAreas = [
  { id: "lanka", name: "Lanka / BHU", pincode: "221005", zone: "South Varanasi" },
  { id: "sigra", name: "Sigra / Rathyatra", pincode: "221010", zone: "Central Varanasi" },
  { id: "shivpur", name: "Shivpur / Gilat Bazar", pincode: "221003", zone: "North-West" },
  { id: "pandeypur", name: "Pandeypur / Paharia", pincode: "221002", zone: "North Varanasi" },
  { id: "sarnath", name: "Sarnath / Ashapur", pincode: "221007", zone: "North-East" },
  { id: "manduadih", name: "Manduadih / BLW", pincode: "221103", zone: "West Varanasi" },
  { id: "chitaipur", name: "Chitaipur / Sundarpur", pincode: "221005", zone: "South-West" },
  { id: "rohania", name: "Rohania / Mohan Sarai", pincode: "221108", zone: "Outer West" },
  { id: "cantt", name: "Cantt / Orderly Bazar", pincode: "221002", zone: "Central-North" },
  { id: "godowlia", name: "Godowlia / Old City", pincode: "221001", zone: "Heritage Zone" },
  { id: "ramnagar", name: "Ramnagar", pincode: "221008", zone: "Across Ganga" },
  { id: "babatpur", name: "Babatpur / Harhua", pincode: "221006", zone: "Airport Road" },
];

export const varanasiRoadAccessOptions = [
  { id: "main_road", label: "Main Road (20+ ft)", note: "Truck & RMC mixer access" },
  { id: "colony_road", label: "Colony Road (12-20 ft)", note: "Mini-tipper & tractor access" },
  { id: "narrow_lane", label: "Gali / Narrow Lane (< 10 ft)", note: "Manual / e-cart unloading" },
];

export const varanasiPlotStatusOptions = [
  { id: "empty_plot", label: "Empty Plot" },
  { id: "demolition_rebuild", label: "Old House / Rebuild" },
  { id: "under_construction", label: "Under Construction" },
  { id: "renovation", label: "Ready Home Renovation" },
];

export const varanasiAuthorityOptions = [
  { id: "vda_approved", label: "VDA / Nagar Nigam Approved" },
  { id: "need_vda_map", label: "Need VDA Map Approval" },
  { id: "not_applicable", label: "Not Applicable / Interior" },
];

export const serviceMaterialSpecs = {
  construction: [
    {
      id: "cement",
      label: "Cement (PPC / OPC 53)",
      keywords: ["cement", "prism", "ultratech", "ambuja", "acc cement", "mp birla", "birla shakti"],
      excludeKeywords: ["paint", "opus", "putty", "primer", "emulsion", "distemper", "adhesive", "waterproof"],
      bestProducts: [
        { name: "UltraTech Cement", spec: "PPC / OPC 53 Grade" },
        { name: "Ambuja Cement", spec: "Plus / Kawach" },
        { name: "Prism Champion Cement", spec: "Duratech / All Weather" },
        { name: "ACC Cement", spec: "Gold / F2R" },
        { name: "MP Birla Cement", spec: "Perfect Plus" },
      ],
    },
    {
      id: "tmt_steel",
      label: "TMT Steel Bars (Saria)",
      keywords: ["tmt", "steel", "saria", "rebar", "tata", "jindal", "kamdhenu"],
      bestProducts: [
        { name: "Tata Tiscon 550D", spec: "Super Ductile" },
        { name: "Jindal Panther Fe-550D", spec: "Earthquake Resistant" },
        { name: "Kamdhenu Nxt", spec: "High Strength TMT" },
        { name: "Shyam Steel FlexiStrong", spec: "Fe-550D" },
        { name: "SAIL SeQR TMT", spec: "PSU Grade Steel" },
      ],
    },
    {
      id: "sand_aggregates",
      label: "Sand (Balu) & Aggregates (Gitti)",
      keywords: ["sand", "balu", "gitti", "aggregate", "stone", "morrum", "son"],
      bestProducts: [
        { name: "Son River Coarse Sand", spec: "Double-Washed RCC" },
        { name: "Fine Plaster Sand", spec: "Sieved Smooth Grade" },
        { name: "20mm Blue Metal Gitti", spec: "Crushed Hard Stone" },
        { name: "10mm Chip Aggregate", spec: "Slab & Beam Mix" },
      ],
    },
    {
      id: "bricks_blocks",
      label: "Bricks / AAC Blocks",
      keywords: ["brick", "bricks", "aac", "block", "fly ash", "red brick"],
      bestProducts: [
        { name: "1st Class Red Bricks", spec: "Avval Kiln Fired" },
        { name: "AAC Lightweight Blocks", spec: "Thermal & Sound Proof" },
        { name: "Fly Ash Bricks", spec: "High Compressive Strength" },
      ],
    },
    {
      id: "putty_paint",
      label: "Wall Putty & Paints",
      keywords: ["paint", "putty", "primer", "emulsion", "asian paints", "berger", "nerolac", "birla opus", "birla white"],
      bestProducts: [
        { name: "Birla White Wall Care Putty", spec: "2-Coat Smooth Base" },
        { name: "Asian Paints Royale / Apex", spec: "Interior & Exterior" },
        { name: "Birla Opus One / Style", spec: "True Look Finish" },
        { name: "Berger Silk / WeatherCoat", spec: "Washable & Dust Guard" },
        { name: "Nerolac Impressions / Excel", spec: "Low VOC Emulsion" },
      ],
    },
    {
      id: "electrical_wiring",
      label: "Electrical Wires & Switches",
      keywords: ["wire", "cable", "switch", "mcb", "polycab", "havells", "anchor", "legrand"],
      bestProducts: [
        { name: "Polycab FR / FRLSH Wires", spec: "99.97% Pure Copper" },
        { name: "Havells Lifeline & MCB Box", spec: "Flame Retardant Safety" },
        { name: "Anchor Roma / Legrand Mylinc", spec: "Modular Switches" },
      ],
    },
    {
      id: "plumbing_pipes",
      label: "Plumbing Pipes & Sanitary",
      keywords: ["pipe", "cpvc", "upvc", "astral", "supreme", "sintex", "jaquar", "hindware"],
      bestProducts: [
        { name: "Astral CPVC / UPVC Pipes", spec: "Leak-Proof Concealed" },
        { name: "Supreme AquaGold / Finolex", spec: "SWR & Water Supply" },
        { name: "Jaquar / Hindware + Sintex Tank", spec: "CP Fittings & Tank" },
      ],
    },
    {
      id: "flooring_tiles",
      label: "Flooring, Tiles & Granite",
      keywords: ["tile", "tiles", "kajaria", "somany", "granite", "marble", "roff"],
      bestProducts: [
        { name: "Kajaria / Somany GVT Tiles", spec: "4x2 / 2x2 Vitrified" },
        { name: "Black Galaxy Granite", spec: "Kitchen & Staircase" },
        { name: "Roff / MYK Laticrete Adhesive", spec: "Polymer Tile Fixing" },
      ],
    },
  ],
  architect: [
    {
      id: "soil_survey",
      label: "Soil Testing & Site Survey",
      keywords: ["soil", "survey", "testing", "level"],
      bestProducts: [
        { name: "Geotechnical Soil Test", spec: "Bearing Capacity Report" },
        { name: "Digital Total Station Survey", spec: "Exact Plot Marking" },
      ],
    },
    {
      id: "drawing_deliverables",
      label: "Drawings & 3D Package",
      keywords: ["drawing", "3d", "elevation", "map", "plan"],
      bestProducts: [
        { name: "Vastu 2D + VDA Sanction Set", spec: "CAD + Submission PDF" },
        { name: "Structural + 3D Front Elevation", spec: "Column, Beam & Render" },
        { name: "3D Interior & Walkthrough", spec: "Room-by-Room Visualization" },
      ],
    },
  ],
  painting: [
    {
      id: "putty_primer",
      label: "Wall Putty & Primer",
      keywords: ["putty", "primer", "birla white", "jk wall", "basecoat"],
      bestProducts: [
        { name: "Birla White Wall Care Putty", spec: "2-Coat Smooth Finish" },
        { name: "JK WallMaxX Putty", spec: "Xtra Long Life" },
        { name: "Asian Paints TruCare Primer", spec: "Interior / Exterior Base" },
        { name: "Berger Seal-O-Primer", spec: "Alkali Resistant" },
      ],
    },
    {
      id: "interior_exterior_paint",
      label: "Interior & Exterior Paints",
      keywords: ["paint", "emulsion", "asian paints", "berger", "nerolac", "birla opus", "opus", "apex", "royale"],
      bestProducts: [
        { name: "Asian Paints Royale", spec: "Luxury Washable Interior" },
        { name: "Asian Paints Apex Ultima", spec: "Weatherproof Exterior" },
        { name: "Birla Opus One / Style", spec: "True Look & Anti-Algal" },
        { name: "Berger Silk Glamor / WeatherCoat", spec: "Rich Sheen & Dust Guard" },
        { name: "Nerolac Impressions / Excel", spec: "Low VOC Finish" },
      ],
    },
  ],
  electrical: [
    {
      id: "wires_cables",
      label: "FR Copper Wires & Cables",
      keywords: ["wire", "cable", "havells", "polycab", "finolex", "kei", "copper"],
      bestProducts: [
        { name: "Polycab FR / FRLSH", spec: "99.97% Pure Copper" },
        { name: "Havells Lifeline Plus", spec: "Heat & Flame Retardant" },
        { name: "Finolex FlameGuard", spec: "Heavy Duty House Wire" },
        { name: "KEI HomeCab FR", spec: "High Conductivity" },
      ],
    },
    {
      id: "switches_mcb",
      label: "Modular Switches & MCB Box",
      keywords: ["switch", "socket", "mcb", "legrand", "anchor", "schneider", "distribution"],
      bestProducts: [
        { name: "Anchor by Panasonic (Roma)", spec: "Classic Modular Range" },
        { name: "Legrand Mylinc / Arteor", spec: "Premium Designer Switches" },
        { name: "Schneider Electric Livia", spec: "Modern Matte Finish" },
        { name: "Havells MCB & Distribution Box", spec: "Short-Circuit & RCCB" },
      ],
    },
    {
      id: "conduit_pipes",
      label: "Conduit Pipes & Earthing",
      keywords: ["conduit", "pvc pipe", "earthing", "fan box"],
      bestProducts: [
        { name: "AKG / Precision Heavy Conduit", spec: "FRLS PVC Wall Pipes" },
        { name: "Copper Plate Earthing Kit", spec: "Full Surge Protection" },
      ],
    },
  ],
  plumbing: [
    {
      id: "pipes_fittings",
      label: "CPVC / UPVC & SWR Pipes",
      keywords: ["pipe", "cpvc", "upvc", "swr", "astral", "supreme", "ashirvad", "finolex"],
      bestProducts: [
        { name: "Astral CPVC Pro & UPVC", spec: "Hot & Cold Water" },
        { name: "Supreme AquaGold", spec: "Heavy Gauge Pipes" },
        { name: "Ashirvad FlowGuard Plus", spec: "Lead-Free CPVC" },
        { name: "Finolex SWR Drainage", spec: "Leak-Proof Ringfit" },
      ],
    },
    {
      id: "tanks_sanitary",
      label: "Water Tank & Sanitary Fittings",
      keywords: ["tank", "sintex", "sanitary", "tap", "faucet", "jaquar", "hindware", "cera", "valve"],
      bestProducts: [
        { name: "Sintex Triple-Layer Tank", spec: "UV & Anti-Bacterial" },
        { name: "Jaquar Bath & Diverter", spec: "Premium Chrome Brass" },
        { name: "Hindware Italian Collection", spec: "Sanitary & Faucets" },
        { name: "Cera Sanitaryware", spec: "Complete Bathroom Set" },
      ],
    },
  ],
  concrete: [
    {
      id: "rcc_cement",
      label: "High-Strength RCC Cement",
      keywords: ["cement", "ultratech", "ambuja", "prism", "acc cement", "opc"],
      excludeKeywords: ["paint", "opus", "putty", "primer", "emulsion", "distemper", "adhesive", "waterproof"],
      bestProducts: [
        { name: "UltraTech OPC 53 Grade", spec: "Fast Setting Slab Mix" },
        { name: "Ambuja Plus / Compocem", spec: "Dense Crack-Free RCC" },
        { name: "Prism Duratech", spec: "High Early Strength" },
        { name: "ACC Gold Water Shield", spec: "Moisture Resistant" },
      ],
    },
    {
      id: "rcc_aggregates",
      label: "Coarse Sand, Gitti & RMC",
      keywords: ["sand", "balu", "gitti", "aggregate", "stone", "rmc"],
      bestProducts: [
        { name: "Double-Washed Son Sand", spec: "Zero Silt RCC Grade" },
        { name: "20mm & 10mm Blue Metal Gitti", spec: "Graded Crushed Stone" },
        { name: "Ready Mix Concrete (M20/M25)", spec: "Transit Mixer + Pump" },
      ],
    },
    {
      id: "admixture_shuttering",
      label: "Waterproofing Admixture & Shuttering",
      keywords: ["admixture", "fixit", "lw+", "shuttering", "chemical"],
      bestProducts: [
        { name: "Dr. Fixit Pidiproof LW+", spec: "Integral Slab Waterproofing" },
        { name: "Fosroc Conplast WL", spec: "Concrete Strength Booster" },
        { name: "Steel Plate Shuttering + Vibrator", spec: "Zero-Honeycomb Finish" },
      ],
    },
  ],
  flooring: [
    {
      id: "tiles_stone",
      label: "Vitrified Tiles / Marble / Granite",
      keywords: ["tile", "tiles", "kajaria", "somany", "granite", "marble", "kota", "johnson"],
      bestProducts: [
        { name: "Kajaria GVT / PGVT Tiles", spec: "4x2 / 2x2 Vitrified" },
        { name: "Somany Durastone", spec: "Scratch & Stain Resistant" },
        { name: "Johnson Marbonite", spec: "High Gloss & Matte" },
        { name: "Black Galaxy / South Granite", spec: "Kitchen & Staircase" },
        { name: "Makrana / Wonder White Marble", spec: "Mirror Diamond Polish" },
      ],
    },
    {
      id: "adhesive_grout",
      label: "Tile Adhesive & Epoxy Grout",
      keywords: ["adhesive", "grout", "epoxy", "roff", "laticrete", "mypox"],
      bestProducts: [
        { name: "Roff New Construction Adhesive", spec: "NSA / T02 Polymer" },
        { name: "MYK Laticrete + Epoxy Grout", spec: "Stain-Free Joint Seal" },
        { name: "WeberSet Tile Adhesive", spec: "Heavy Wall & Floor" },
      ],
    },
  ],
  waterproofing: [
    {
      id: "waterproof_chemicals",
      label: "Elastomeric Coating & Chemicals",
      keywords: ["waterproof", "fixit", "fosroc", "sika", "damp proof", "smartcare", "chemical"],
      bestProducts: [
        { name: "Dr. Fixit Newcoat / Raincoat", spec: "7-Year Roof & Wall Shield" },
        { name: "Asian Paints SmartCare Damp Proof", spec: "Fiber Reinforced Coat" },
        { name: "Fosroc Brushbond RFX", spec: "Terrace & Tank Membrane" },
        { name: "SikaTop Seal 107", spec: "Bathroom & Basement Seal" },
      ],
    },
    {
      id: "reinforcement_mesh",
      label: "Fiber Mesh & Crack Filler",
      keywords: ["mesh", "fiber", "crack", "sealant", "grouting"],
      bestProducts: [
        { name: "Fiberglass Non-Woven Mesh", spec: "Corner & Joint Reinforcement" },
        { name: "Dr. Fixit Crack-X Paste", spec: "Elastomeric Crack Filler" },
        { name: "PU / Crystalline Injection Grout", spec: "Basement Seepage Stop" },
      ],
    },
  ],
};

export const PACKAGE_TIER_META = [
  {
    id: "basic",
    name: "Basic",
    tagline: "Reliable standard-grade materials for budget builds",
    multiplier: 1,
    badge: "Value",
  },
  {
    id: "premium",
    name: "Premium",
    tagline: "Balanced top-selling brands with upgraded finishes",
    multiplier: 1.15,
    badge: "Most Popular",
  },
  {
    id: "luxury",
    name: "Luxury",
    tagline: "High-end architectural brands & seismic-grade specs",
    multiplier: 1.35,
    badge: "High-End",
  },
  {
    id: "super_luxury",
    name: "Super Luxury",
    tagline: "Flagship designer brands, RMC & signature finishes",
    multiplier: 1.6,
    badge: "Flagship",
  },
];

const CONSTRUCTION_TIER_SPECS = {
  basic: [
    { category: "Cement", brand: "Prism Champion / MP Birla PPC", spec: "IS-1489 Standard Grade" },
    { category: "TMT Steel", brand: "Kamdhenu Nxt / SAIL Fe-500D", spec: "Standard Seismic Bar" },
    { category: "Sand & Gitti", brand: "Son River Sand + 20mm Gitti", spec: "Cleaned Site Mix" },
    { category: "Bricks / Blocks", brand: "1st Class Red Bricks / Fly Ash", spec: "Standard Kiln Fired" },
    { category: "Wall Putty & Paints", brand: "Birla White Putty + Tractor Emulsion", spec: "Interior & Exterior Base" },
    { category: "Electrical", brand: "Finolex FR Wires + Anchor Roma", spec: "Standard Modular Setup" },
    { category: "Plumbing", brand: "Supreme / Finolex CPVC & SWR", spec: "Standard Cera Fittings" },
    { category: "Flooring & Tiles", brand: "Standard Vitrified 2x2 + Roff", spec: "Upto ₹55/sq.ft Tile Allowance" },
  ],
  premium: [
    { category: "Cement", brand: "Ambuja Plus / UltraTech PPC", spec: "High Density PPC" },
    { category: "TMT Steel", brand: "Jindal Panther Fe-550D", spec: "Earthquake Resistant" },
    { category: "Sand & Gitti", brand: "Double-Washed Son Sand + 20mm Gitti", spec: "Zero-Silt RCC Mix" },
    { category: "Bricks / Blocks", brand: "Avval Red Bricks / AAC Blocks", spec: "Precision Masonry" },
    { category: "Wall Putty & Paints", brand: "Birla White Putty + Asian Paints Apcolite / Ace", spec: "2-Coat Putty + Weather Guard" },
    { category: "Electrical", brand: "Polycab FR + Anchor Penta / Legrand Mylinc", spec: "MCB + Surge Protection" },
    { category: "Plumbing", brand: "Astral CPVC + Jaquar / Hindware Basic", spec: "Sintex Triple-Layer Tank" },
    { category: "Flooring & Tiles", brand: "Kajaria / Somany 2x4 GVT + Granite", spec: "Upto ₹85/sq.ft Tile Allowance" },
  ],
  luxury: [
    { category: "Cement", brand: "UltraTech Super / OPC 53", spec: "High Early Strength RCC" },
    { category: "TMT Steel", brand: "Tata Tiscon 550D", spec: "Super Ductile Seismic Grade" },
    { category: "Sand & Gitti", brand: "Double-Washed Coarse Sand + Graded Gitti", spec: "Lab-Tested Aggregate" },
    { category: "Bricks / Blocks", brand: "AAC Thermal Blocks / Avval Kiln", spec: "Heat & Sound Insulated" },
    { category: "Wall Putty & Paints", brand: "JK WallMaxX + Asian Paints Royale / Apex", spec: "Luxury Washable + Anti-Algal" },
    { category: "Electrical", brand: "Polycab FRLSH + Legrand Arteor + Havells MCB", spec: "Fire-Retardant Concealed" },
    { category: "Plumbing", brand: "Astral CPVC Pro + Jaquar Diverter", spec: "Concealed Cistern + Pressure Pump" },
    { category: "Flooring & Tiles", brand: "Kajaria / Johnson PGVT 4x2 + Black Galaxy Granite", spec: "MYK Laticrete + Epoxy Grout" },
  ],
  super_luxury: [
    { category: "Cement", brand: "UltraTech Weather Plus / OPC 53", spec: "Moisture Shield + Integral LW+" },
    { category: "TMT Steel", brand: "Tata Tiscon 550D SD", spec: "CRS Corrosion-Resistant Steel" },
    { category: "Sand & Gitti", brand: "Washed Coarse Sand + Ready Mix Concrete (M25)", spec: "Transit Mixer + Vibrator" },
    { category: "Bricks / Blocks", brand: "Precision AAC Blocks + Acoustic Wall", spec: "Ultra-Light & Crack-Free" },
    { category: "Wall Putty & Paints", brand: "Birla Opus One / Royale Aspira + Apex Ultima Protek", spec: "7-Year Warranty Designer Finish" },
    { category: "Electrical", brand: "Havells FRLSH + Schneider / Legrand Automation", spec: "Smart Touch & Full Earthing" },
    { category: "Plumbing", brand: "Astral Pro + Jaquar Artize / Hindware Italian", spec: "Premium Thermostat & Tank" },
    { category: "Flooring & Tiles", brand: "Italian Marble / Kajaria Large Slab", spec: "Diamond Mirror Polish + Epoxy" },
  ],
};

export function getServiceTierPackages(service) {
  if (!service) return [];
  const specs = serviceMaterialSpecs[service.id] || [];

  return PACKAGE_TIER_META.map((tier, tierIdx) => {
    const rate = Math.round((service.withMaterialRate || 0) * tier.multiplier);
    let categorySpecs = [];

    if (service.id === "construction" && CONSTRUCTION_TIER_SPECS[tier.id]) {
      categorySpecs = CONSTRUCTION_TIER_SPECS[tier.id];
    } else {
      categorySpecs = specs.map((grp) => {
        const opts = grp.bestProducts || [];
        // Pick progressively higher-tier brand from bestProducts or cycle cleanly
        const pickIdx = Math.min(opts.length - 1, Math.max(0, Math.round((tierIdx / 3) * (opts.length - 1))));
        const chosen = opts[pickIdx] || opts[0];
        return {
          category: grp.label.split(" (")[0],
          brand: chosen?.name || "Top Brand",
          spec: chosen?.spec ? `${chosen.spec} (${tier.name})` : `${tier.name} Grade`,
        };
      });
    }

    return {
      ...tier,
      rate,
      categorySpecs,
    };
  });
}



