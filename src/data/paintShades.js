// Pre-loaded shade catalogue (Birla Opus shade card + popular Asian Paints shades)
// Organized by color family and base depth tier: "white" | "light" | "medium" | "dark"

export const SHADE_FAMILIES = [
  "All",
  "Whites & Neutrals",
  "Yellows & Oranges",
  "Reds & Purples",
  "Blues & Greens",
];

export const PURE_WHITE_SHADE = {
  code: "0001",
  name: "Pure White (Base)",
  hex: "#FFFFFF",
  tier: "white",
  family: "Whites & Neutrals",
  brand: "All",
};

export const PAINT_SHADES = [
  PURE_WHITE_SHADE,

  // Whites & Neutrals (Birla Opus shade card)
  { code: "WW 0001", name: "River Rapids", hex: "#EFEFEA", tier: "light", family: "Whites & Neutrals", brand: "Birla Opus" },
  { code: "WW 0012", name: "Alabaster", hex: "#ECE9E2", tier: "light", family: "Whites & Neutrals", brand: "Birla Opus" },
  { code: "WW 0018", name: "Starched Aprons", hex: "#EBE6DA", tier: "light", family: "Whites & Neutrals", brand: "Birla Opus" },
  { code: "WW 0014", name: "Kora Kaagaz", hex: "#EAE5D9", tier: "light", family: "Whites & Neutrals", brand: "Birla Opus" },
  { code: "WW 0060", name: "Bread Butter Sandwich", hex: "#E6E0D3", tier: "light", family: "Whites & Neutrals", brand: "Birla Opus" },
  { code: "NN 9000", name: "People Magnet", hex: "#DDD2B8", tier: "light", family: "Whites & Neutrals", brand: "Birla Opus" },
  { code: "WW 0026", name: "Steamed Idlis", hex: "#E3DFD3", tier: "light", family: "Whites & Neutrals", brand: "Birla Opus" },
  { code: "NN 9087", name: "My Book of Hymns", hex: "#D9D2C5", tier: "light", family: "Whites & Neutrals", brand: "Birla Opus" },
  { code: "NN 9497", name: "Pandemic Pals", hex: "#C8C6BC", tier: "light", family: "Whites & Neutrals", brand: "Birla Opus" },
  { code: "NN 9418", name: "A Satisfactory Haggle", hex: "#B5BCBA", tier: "light", family: "Whites & Neutrals", brand: "Birla Opus" },
  { code: "NN 9547", name: "Cuba Libre", hex: "#ABA9A3", tier: "medium", family: "Whites & Neutrals", brand: "Birla Opus" },
  { code: "NN 9531", name: "It Might Rain Today", hex: "#9E9B95", tier: "medium", family: "Whites & Neutrals", brand: "Birla Opus" },
  { code: "IN 9496", name: "Save a Story", hex: "#A89B8C", tier: "medium", family: "Whites & Neutrals", brand: "Birla Opus" },
  { code: "NN 9156", name: "On the Prowl", hex: "#9E7E60", tier: "medium", family: "Whites & Neutrals", brand: "Birla Opus" },
  { code: "NN 9190", name: "Brown Paper Packages", hex: "#B3997E", tier: "medium", family: "Whites & Neutrals", brand: "Birla Opus" },
  { code: "NN 9180", name: "Baked Terracotta", hex: "#9B7A67", tier: "medium", family: "Whites & Neutrals", brand: "Birla Opus" },
  { code: "NN 9164", name: "Manzil", hex: "#9B8673", tier: "medium", family: "Whites & Neutrals", brand: "Birla Opus" },

  // Yellows & Oranges (Birla Opus shade card)
  { code: "YY 1001", name: "Pineapple Juice", hex: "#EAEBC1", tier: "light", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "YY 1014", name: "Chill", hex: "#EFECC6", tier: "light", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "YY 1018", name: "Sheer Curtains", hex: "#EFEAD3", tier: "light", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "NY 9004", name: "Bananas on Toast", hex: "#DDD2A6", tier: "light", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "YY 1517", name: "Just Woke Up", hex: "#EAE0A4", tier: "light", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "YR 2106", name: "Family Heirloom", hex: "#DFC9B1", tier: "light", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "NN 9051", name: "Puddles of Light", hex: "#CBB88A", tier: "light", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "YY 1028", name: "Pineapple Upside Down", hex: "#DFD08A", tier: "light", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "YR 2208", name: "Sunset in Winter", hex: "#DFB898", tier: "light", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "YY 1123", name: "Follow the Sun", hex: "#BDA46D", tier: "medium", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "YR 2025", name: "Silken Sheen", hex: "#C4A362", tier: "medium", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "NN 9185", name: "Holiday Glow", hex: "#AF8B6D", tier: "medium", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "YY 1108", name: "Pale Gold", hex: "#D5C666", tier: "medium", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "YR 2019", name: "Boiled Sweets", hex: "#CEAC54", tier: "medium", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "YR 2125", name: "A Box of Flies", hex: "#C49164", tier: "medium", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "YY 1112", name: "Yellow Warbler", hex: "#D6C43E", tier: "dark", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "YR 2052", name: "Deep Mustard", hex: "#C39D54", tier: "dark", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "YR 2206", name: "Annatto Seeds", hex: "#B57857", tier: "dark", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "YY 1803", name: "English Mustard", hex: "#CEAA43", tier: "dark", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "YR 2084", name: "Fields of Pumpkins", hex: "#C6833D", tier: "dark", family: "Yellows & Oranges", brand: "Birla Opus" },
  { code: "YR 2173", name: "Pickled Carrots", hex: "#C76B45", tier: "dark", family: "Yellows & Oranges", brand: "Birla Opus" },

  // Reds & Purples (Birla Opus shade card)
  { code: "NN 9265", name: "Floating Flowers", hex: "#E4D7D0", tier: "light", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "NN 9272", name: "Soft Talcum", hex: "#D8D3D1", tier: "light", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "PP 4153", name: "Kindred Spirit", hex: "#C8CCD5", tier: "light", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "RR 3067", name: "Post Modern Pink", hex: "#DFC3BC", tier: "light", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "PP 4074", name: "Winter Garden", hex: "#CDB2BC", tier: "light", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "PP 4151", name: "Satin Scarf", hex: "#B2BEDB", tier: "light", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "NN 9277", name: "Topped Carts", hex: "#9E7875", tier: "medium", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "NN 9323", name: "Light Champagne Pink", hex: "#A58A94", tier: "medium", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "PP 4202", name: "Dayflower", hex: "#ACB8DC", tier: "light", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "RR 3068", name: "Jaipur Red", hex: "#AA6662", tier: "medium", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "RR 3078", name: "Begonias", hex: "#CB8791", tier: "medium", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "PP 4154", name: "Grandeur", hex: "#7687BF", tier: "medium", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "RR 3050", name: "Rose Dust", hex: "#B45E60", tier: "medium", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "PP 4067", name: "Onion Pink", hex: "#BA739D", tier: "medium", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "PP 4165", name: "Brinjal Flowers", hex: "#6469AF", tier: "dark", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "RR 3125", name: "Dull Maroon", hex: "#8F4046", tier: "dark", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "NN 9326", name: "Akbar's Rose Garden", hex: "#8E4B63", tier: "dark", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "PP 4803", name: "Glory Bush", hex: "#50449F", tier: "dark", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "RR 3053", name: "A Painting in Thiksey", hex: "#A43737", tier: "dark", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "PP 4078", name: "Dark Dahlias", hex: "#8B517B", tier: "dark", family: "Reds & Purples", brand: "Birla Opus" },
  { code: "PP 4180", name: "Holy Basil", hex: "#6B458B", tier: "dark", family: "Reds & Purples", brand: "Birla Opus" },

  // Blues & Blue-Greens (Birla Opus shade card)
  { code: "BB 5009", name: "The Clouds Have Shapes", hex: "#B5C3D4", tier: "light", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BB 5014", name: "Harps in Heaven", hex: "#BCCFD9", tier: "light", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BG 6003", name: "Lonely Cloud", hex: "#A9C8CC", tier: "light", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BB 5015", name: "Dusky Indigo", hex: "#9EB6DF", tier: "light", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BB 5072", name: "Eternally Elegant", hex: "#9CC5DF", tier: "light", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BG 6005", name: "Almost Blue", hex: "#93C2C1", tier: "light", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BB 5060", name: "December Mornings", hex: "#89B6E3", tier: "light", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BB 5050", name: "Easy Hope", hex: "#76C7EC", tier: "light", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BG 6077", name: "Light and Leaf", hex: "#7ECAB8", tier: "light", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BB 5010", name: "A Cool Plunge", hex: "#6B8EC4", tier: "medium", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BB 5075", name: "By the Lakeside", hex: "#5C9FD8", tier: "medium", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BG 6106", name: "Summer Sea", hex: "#2A988E", tier: "medium", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BB 5002", name: "Cornflowers are Blue", hex: "#8EA4D8", tier: "medium", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BB 5130", name: "Forget-Me-Nots", hex: "#5087CC", tier: "medium", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BG 6013", name: "Malabar Coast", hex: "#1F8B9C", tier: "medium", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BB 5021", name: "Old Ink Pen", hex: "#456FA7", tier: "dark", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BB 5124", name: "Ferry to Panjim", hex: "#2C73B9", tier: "dark", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BB 5180", name: "Picasso's Blue Period", hex: "#0F8DB5", tier: "dark", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BB 5046", name: "Kutchi Night", hex: "#26558B", tier: "dark", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BB 5111", name: "Salvador Do Mundo", hex: "#1E66AC", tier: "dark", family: "Blues & Greens", brand: "Birla Opus" },
  { code: "BB 5175", name: "Peacock's Rain", hex: "#0E77A8", tier: "dark", family: "Blues & Greens", brand: "Birla Opus" },

  // Popular Asian Paints shades
  { code: "1205", name: "Alpine", hex: "#F2EFE9", tier: "light", family: "Whites & Neutrals", brand: "Asian Paints" },
  { code: "2370", name: "Cascade Green", hex: "#9EBC83", tier: "medium", family: "Blues & Greens", brand: "Asian Paints" },
  { code: "7328", name: "Mist Blue", hex: "#B8D4E8", tier: "light", family: "Blues & Greens", brand: "Asian Paints" },
  { code: "8109", name: "Crimson Red", hex: "#B01C2E", tier: "dark", family: "Reds & Purples", brand: "Asian Paints" },
  { code: "8155", name: "Royal Purple", hex: "#5B2C6F", tier: "dark", family: "Reds & Purples", brand: "Asian Paints" },
];

export const SHADE_TIER_LABELS = {
  white: "White (Base)",
  light: "Light",
  medium: "Medium",
  dark: "Dark",
};

const INTERIOR_ONLY_CODES = new Set([
  "RR 3067", "PP 4074", "PP 4151", "NN 9277", "NN 9323", "PP 4202",
  "RR 3078", "PP 4154", "PP 4067", "PP 4165", "NN 9326", "PP 4803",
  "PP 4078", "PP 4180", "PP 4153", "8155",
]);

export function shadesForScope(scope = "both") {
  if (scope !== "exterior") return PAINT_SHADES;
  return PAINT_SHADES.filter((s) => !INTERIOR_ONLY_CODES.has(s.code));
}

export function formatShadeParam(shade) {
  if (!shade || shade.tier === "white" || shade.code === "0001") return "";
  return `${shade.code} - ${shade.name}`;
}

export function findShadeByParam(param) {
  const raw = String(param || "").trim();
  if (!raw) return PURE_WHITE_SHADE;
  const codePart = raw.split(" - ")[0].trim().toLowerCase();
  const full = raw.toLowerCase();
  const found = PAINT_SHADES.find(
    (s) => s.code.toLowerCase() === codePart || formatShadeParam(s).toLowerCase() === full || s.name.toLowerCase() === full
  );
  if (found) return found;
  return { code: raw.split(" - ")[0].trim(), name: raw.includes(" - ") ? raw.split(" - ").slice(1).join(" - ").trim() : "Custom Shade", hex: "#CBD5E1", tier: "medium", family: "All", brand: "Custom" };
}

export function detectShadeTierFromHex(hex) {
  const clean = String(hex || "").replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return "medium";
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  const lPct = l * 100;
  const sPct = s * 100;
  if (lPct >= 95 && sPct <= 8) return "white";
  if (lPct >= 72) return "light";
  if (lPct < 45 || (sPct >= 65 && lPct < 60)) return "dark";
  return "medium";
}
