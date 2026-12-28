export const constructionServices = [
  {
    id: "construction",
    name: "Construction services",
    shortName: "Construction",
    subtitle: "House and building",
    subServices: ["House construction", "Building construction", "Renovation", "Home extension"],
    withMaterialRate: 1550, // per sq.ft
    withoutMaterialRate: 240, // per sq.ft
    minArea: 500,
    defaultArea: 1000,
  },
  {
    id: "architect",
    name: "Engineer and architect services",
    shortName: "Architect",
    subtitle: "Map, design and 3D",
    subServices: ["Building map", "Architect", "Structural engineer", "Civil engineer", "Site supervisor"],
    withMaterialRate: 45, // Full plan + 3D + visits
    withoutMaterialRate: 18, // 2D map design only
    minArea: 500,
    defaultArea: 1200,
  },
  {
    id: "painting",
    name: "Painting services",
    shortName: "Painting",
    subtitle: "Inside and outside",
    subServices: ["Inside walls", "Outside walls", "Texture", "Putty"],
    withMaterialRate: 35,
    withoutMaterialRate: 12,
    minArea: 500,
    defaultArea: 1500,
  },
  {
    id: "electrical",
    name: "Electrical services",
    shortName: "Electrical",
    subtitle: "Wiring and fitting",
    subServices: ["Wiring", "Lights", "Switchboard", "Inverter", "Solar"],
    withMaterialRate: 195,
    withoutMaterialRate: 40,
    minArea: 300,
    defaultArea: 800,
  },
  {
    id: "plumbing",
    name: "Plumbing services",
    shortName: "Plumbing",
    subtitle: "Pipes and sanitary",
    subServices: ["Pipes", "Bathroom fittings", "Water tank", "Drainage", "Leak repair"],
    withMaterialRate: 180,
    withoutMaterialRate: 45,
    minArea: 300,
    defaultArea: 800,
  },
  {
    id: "concrete",
    name: "Cement and concrete services",
    shortName: "Concrete",
    subtitle: "RCC and slab casting",
    subServices: ["RCC work", "Slab casting", "Concrete", "Plaster"],
    withMaterialRate: 480,
    withoutMaterialRate: 65,
    minArea: 400,
    defaultArea: 1000,
  },
  {
    id: "flooring",
    name: "Flooring services",
    shortName: "Flooring",
    subtitle: "Tiles and granite",
    subServices: ["Tiles", "Marble", "Granite", "Kota stone", "Floor polishing"],
    withMaterialRate: 145,
    withoutMaterialRate: 35,
    minArea: 300,
    defaultArea: 800,
  },
  {
    id: "waterproofing",
    name: "Waterproofing services",
    shortName: "Waterproofing",
    subtitle: "Roof and basement",
    subServices: ["Roof", "Terrace", "Bathroom", "Basement"],
    withMaterialRate: 65,
    withoutMaterialRate: 20,
    minArea: 300,
    defaultArea: 1000,
  },
];

/** The two ways to book a service: [{ mode, label, rate }] */
export const serviceRates = (service) => {
  const design = service.id === "architect";
  return [
    { mode: "with_material", label: design ? "Full package" : "With material", rate: service.withMaterialRate },
    { mode: "without_material", label: design ? "Design only" : "Labour only", rate: service.withoutMaterialRate },
  ];
};

/** Where the engineers go. The pincode goes into the booking. */
export const varanasiServiceAreas = [
  { id: "lanka", name: "Lanka / BHU", pincode: "221005" },
  { id: "sigra", name: "Sigra / Rathyatra", pincode: "221010" },
  { id: "shivpur", name: "Shivpur / Gilat Bazar", pincode: "221003" },
  { id: "pandeypur", name: "Pandeypur / Paharia", pincode: "221002" },
  { id: "sarnath", name: "Sarnath / Ashapur", pincode: "221007" },
  { id: "manduadih", name: "Manduadih / BLW", pincode: "221103" },
  { id: "chitaipur", name: "Chitaipur / Sundarpur", pincode: "221005" },
  { id: "rohania", name: "Rohania / Mohan Sarai", pincode: "221108" },
  { id: "cantt", name: "Cantt / Orderly Bazar", pincode: "221002" },
  { id: "godowlia", name: "Godowlia / Old City", pincode: "221001" },
  { id: "ramnagar", name: "Ramnagar", pincode: "221008" },
  { id: "babatpur", name: "Babatpur / Harhua", pincode: "221006" },
];

/** What an engineer likes to know before the visit. All of it may be left out. only: the services it is asked for. */
export const SITE_QUESTIONS = [
  { id: "building", label: "Building", options: ["House", "Flat", "Shop or office", "Empty plot"] },
  { id: "floors", label: "Floors", options: ["Ground floor", "G + 1", "G + 2", "G + 3 or more"] },
  { id: "road", label: "Road to the site", options: ["Main road, 20 ft or wider", "Colony road, 12 to 20 ft", "Gali, under 12 ft"] },
  { id: "site", label: "The site now", options: ["Empty", "Old house to rebuild", "Being built", "Ready, needs renovation"], only: ["construction", "architect"] },
  { id: "map", label: "Map from VDA or Nagar Nigam", options: ["Approved", "I need help with it", "Not needed"], only: ["construction", "architect"] },
];

/** Grades of the work with material. A grade costs the service's rate times `times`. */
export const GRADES = [
  { id: "basic", name: "Basic", times: 1 },
  { id: "premium", name: "Premium", times: 1.15 },
  { id: "luxury", name: "Luxury", times: 1.35 },
  { id: "super_luxury", name: "Super luxury", times: 1.6 },
];

/** The materials of each service, with the brands a customer can ask for */
const SERVICE_MATERIALS = {
  construction: [
    { id: "cement", name: "Cement", options: ["UltraTech", "Ambuja", "Prism Champion", "ACC", "MP Birla"] },
    { id: "steel", name: "TMT steel", options: ["Tata Tiscon 550D", "Jindal Panther Fe 550D", "Kamdhenu Nxt", "Shyam Steel FlexiStrong", "SAIL SeQR"] },
    { id: "sand", name: "Sand and gitti", options: ["Son river sand and 20 mm gitti", "Ready mix concrete"] },
    { id: "bricks", name: "Bricks or blocks", options: ["First class red bricks", "AAC blocks", "Fly ash bricks"] },
    { id: "paint", name: "Putty and paint", options: ["Asian Paints", "Birla Opus", "Berger", "Nerolac"] },
    { id: "electrical", name: "Wires and switches", options: ["Polycab", "Havells", "Finolex", "Anchor", "Legrand"] },
    { id: "plumbing", name: "Pipes and fittings", options: ["Astral", "Supreme", "Finolex", "Jaquar", "Hindware"] },
    { id: "flooring", name: "Tiles and granite", options: ["Kajaria", "Somany", "Johnson", "Granite", "Marble"] },
  ],
  painting: [
    { id: "putty", name: "Putty and primer", options: ["Birla White Wall Care", "JK WallMaxX", "Asian Paints TruCare", "Berger Seal-O-Primer"] },
    { id: "paint", name: "Paint", options: ["Asian Paints Royale", "Asian Paints Apex Ultima", "Birla Opus", "Berger Silk or WeatherCoat", "Nerolac Impressions or Excel"] },
  ],
  electrical: [
    { id: "wires", name: "Wires and cables", options: ["Polycab FR or FRLSH", "Havells Lifeline Plus", "Finolex FlameGuard", "KEI HomeCab FR"] },
    { id: "switches", name: "Switches and MCB box", options: ["Anchor Roma", "Legrand Mylinc or Arteor", "Schneider Livia", "Havells"] },
    { id: "conduit", name: "Conduit pipes and earthing", options: ["AKG or Precision conduit", "Copper plate earthing"] },
  ],
  plumbing: [
    { id: "pipes", name: "Water and drain pipes", options: ["Astral CPVC and UPVC", "Supreme AquaGold", "Ashirvad FlowGuard Plus", "Finolex SWR"] },
    { id: "sanitary", name: "Tank and bathroom fittings", options: ["Sintex tank", "Jaquar", "Hindware", "Cera"] },
  ],
  concrete: [
    { id: "cement", name: "Cement", options: ["UltraTech OPC 53", "Ambuja Plus or Compocem", "Prism Duratech", "ACC Gold"] },
    { id: "aggregate", name: "Sand, gitti or ready mix", options: ["Double washed Son sand", "20 mm and 10 mm gitti", "Ready mix concrete M20 or M25"] },
    { id: "shuttering", name: "Admixture and shuttering", options: ["Dr. Fixit Pidiproof LW+", "Fosroc Conplast WL", "Steel plate shuttering with vibrator"] },
  ],
  flooring: [
    { id: "tiles", name: "Tiles or stone", options: ["Kajaria GVT or PGVT", "Somany Durastone", "Johnson Marbonite", "Granite", "Marble"] },
    { id: "adhesive", name: "Adhesive and grout", options: ["Roff", "MYK Laticrete", "Weber"] },
  ],
  waterproofing: [
    { id: "coating", name: "Coating and chemicals", options: ["Dr. Fixit Newcoat or Raincoat", "Asian Paints SmartCare", "Fosroc Brushbond", "SikaTop Seal 107"] },
    { id: "mesh", name: "Mesh and crack filler", options: ["Fibre mesh", "Dr. Fixit Crack-X", "Injection grout"] },
  ],
};

/** What goes into a house in each grade: [brand, note] */
const HOUSE_IN_GRADE = {
  basic: {
    cement: ["Prism Champion or MP Birla PPC", "To IS 1489"],
    steel: ["Kamdhenu Nxt or SAIL, Fe 500D", ""],
    sand: ["Son river sand and 20 mm gitti", "Mixed at the site"],
    bricks: ["First class red bricks or fly ash bricks", ""],
    paint: ["Birla White putty and Tractor Emulsion", ""],
    electrical: ["Finolex FR wires, Anchor Roma switches", ""],
    plumbing: ["Supreme or Finolex pipes", "Cera fittings"],
    flooring: ["Vitrified tiles 2 x 2 ft", "Tiles up to ₹55 / sq ft"],
  },
  premium: {
    cement: ["Ambuja Plus or UltraTech PPC", ""],
    steel: ["Jindal Panther Fe 550D", "For earthquake zones"],
    sand: ["Double washed Son sand and 20 mm gitti", "No silt"],
    bricks: ["Avval red bricks or AAC blocks", ""],
    paint: ["Birla White putty, Asian Paints Apcolite and Ace", "Two coats of putty"],
    electrical: ["Polycab FR wires, Anchor Penta or Legrand Mylinc switches", "MCB and surge protection"],
    plumbing: ["Astral pipes, Jaquar or Hindware fittings", "Sintex triple layer tank"],
    flooring: ["Kajaria or Somany tiles 2 x 4 ft, granite", "Tiles up to ₹85 / sq ft"],
  },
  luxury: {
    cement: ["UltraTech Super or OPC 53", ""],
    steel: ["Tata Tiscon 550D", "For earthquake zones"],
    sand: ["Double washed coarse sand and graded gitti", "Tested in a lab"],
    bricks: ["AAC blocks or Avval bricks", "Keep out heat and sound"],
    paint: ["JK WallMaxX putty, Asian Paints Royale and Apex", "Washable inside, against algae outside"],
    electrical: ["Polycab FRLSH wires, Legrand Arteor switches, Havells MCB", "Fire retardant"],
    plumbing: ["Astral CPVC Pro pipes, Jaquar fittings", "Concealed cistern, pressure pump"],
    flooring: ["Kajaria or Johnson tiles 4 x 2 ft, Black Galaxy granite", "Epoxy grout"],
  },
  super_luxury: {
    cement: ["UltraTech Weather Plus or OPC 53", "With a waterproofing admixture"],
    steel: ["Tata Tiscon 550D SD", "Resists rust"],
    sand: ["Washed sand and ready mix concrete M25", "Transit mixer and vibrator"],
    bricks: ["AAC blocks and acoustic walls", ""],
    paint: ["Birla Opus One or Royale Aspira, Apex Ultima Protek", "Designer finish"],
    electrical: ["Havells FRLSH wires, Schneider or Legrand automation", "Touch switches, full earthing"],
    plumbing: ["Astral Pro pipes, Jaquar Artize or Hindware Italian fittings", "Thermostat"],
    flooring: ["Italian marble or large Kajaria slabs", "Mirror polish"],
  },
};

/**
 * The materials in the price: [{ id, name, brands, note, options }]. Only a house has a list for each grade;
 * for other work it is the brands to choose from, and the engineer shows what fits the grade.
 */
export function materialsOf(service, gradeId) {
  const inGrade = service.id === "construction" ? HOUSE_IN_GRADE[gradeId] : null;
  return (SERVICE_MATERIALS[service.id] || []).map((material) => {
    const [brands, note] = inGrade ? inGrade[material.id] : [material.options.join(", "), ""];
    return { ...material, brands, note };
  });
}
