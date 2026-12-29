// The colours customers can choose, by how dark they are (docs/rules.md 8.6): code and name. The website's list
// (src/data/paintShades.js) also knows how they look; src/utils/colorantRates.test.js keeps both equal.
const { SHADE_TIERS, cleanShadeCode } = require("./colorantRates");

const SHADES = {
  light: {
    "WW 0001": "River Rapids",
    "WW 0012": "Alabaster",
    "WW 0018": "Starched Aprons",
    "WW 0014": "Kora Kaagaz",
    "WW 0060": "Bread Butter Sandwich",
    "NN 9000": "People Magnet",
    "WW 0026": "Steamed Idlis",
    "NN 9087": "My Book of Hymns",
    "NN 9497": "Pandemic Pals",
    "NN 9418": "A Satisfactory Haggle",
    "YY 1001": "Pineapple Juice",
    "YY 1014": "Chill",
    "YY 1018": "Sheer Curtains",
    "NY 9004": "Bananas on Toast",
    "YY 1517": "Just Woke Up",
    "YR 2106": "Family Heirloom",
    "NN 9051": "Puddles of Light",
    "YY 1028": "Pineapple Upside Down",
    "YR 2208": "Sunset in Winter",
    "NN 9265": "Floating Flowers",
    "NN 9272": "Soft Talcum",
    "PP 4153": "Kindred Spirit",
    "RR 3067": "Post Modern Pink",
    "PP 4074": "Winter Garden",
    "PP 4151": "Satin Scarf",
    "PP 4202": "Dayflower",
    "BB 5009": "The Clouds Have Shapes",
    "BB 5014": "Harps in Heaven",
    "BG 6003": "Lonely Cloud",
    "BB 5015": "Dusky Indigo",
    "BB 5072": "Eternally Elegant",
    "BG 6005": "Almost Blue",
    "BB 5060": "December Mornings",
    "BB 5050": "Easy Hope",
    "BG 6077": "Light and Leaf",
    "1205": "Alpine, Asian Paints",
    "7328": "Mist Blue, Asian Paints",
  },
  medium: {
    "NN 9547": "Cuba Libre",
    "NN 9531": "It Might Rain Today",
    "IN 9496": "Save a Story",
    "NN 9156": "On the Prowl",
    "NN 9190": "Brown Paper Packages",
    "NN 9180": "Baked Terracotta",
    "NN 9164": "Manzil",
    "YY 1123": "Follow the Sun",
    "YR 2025": "Silken Sheen",
    "NN 9185": "Holiday Glow",
    "YY 1108": "Pale Gold",
    "YR 2019": "Boiled Sweets",
    "YR 2125": "A Box of Flies",
    "NN 9277": "Topped Carts",
    "NN 9323": "Light Champagne Pink",
    "RR 3068": "Jaipur Red",
    "RR 3078": "Begonias",
    "PP 4154": "Grandeur",
    "RR 3050": "Rose Dust",
    "PP 4067": "Onion Pink",
    "BB 5010": "A Cool Plunge",
    "BB 5075": "By the Lakeside",
    "BG 6106": "Summer Sea",
    "BB 5002": "Cornflowers are Blue",
    "BB 5130": "Forget-Me-Nots",
    "BG 6013": "Malabar Coast",
    "2370": "Cascade Green, Asian Paints",
  },
  dark: {
    "YY 1112": "Yellow Warbler",
    "YR 2052": "Deep Mustard",
    "YR 2206": "Annatto Seeds",
    "YY 1803": "English Mustard",
    "YR 2084": "Fields of Pumpkins",
    "YR 2173": "Pickled Carrots",
    "PP 4165": "Brinjal Flowers",
    "RR 3125": "Dull Maroon",
    "NN 9326": "Akbar's Rose Garden",
    "PP 4803": "Glory Bush",
    "RR 3053": "A Painting in Thiksey",
    "PP 4078": "Dark Dahlias",
    "PP 4180": "Holy Basil",
    "BB 5021": "Old Ink Pen",
    "BB 5124": "Ferry to Panjim",
    "BB 5180": "Picasso's Blue Period",
    "BB 5046": "Kutchi Night",
    "BB 5111": "Salvador Do Mundo",
    "BB 5175": "Peacock's Rain",
    "8109": "Crimson Red, Asian Paints",
    "8155": "Royal Purple, Asian Paints",
  },
};

// The colour of an order line. A code from the list has its own tier, whatever was sent; for any other code the customer
// says how dark it is. null when it can't be a colour.
function chosenShade(sentCode, sentTier) {
  const code = cleanShadeCode(sentCode);
  if (!code) return null;
  const listed = SHADE_TIERS.find((tier) => Object.hasOwn(SHADES[tier], code));
  if (listed) return { code, name: SHADES[listed][code], tier: listed };
  return SHADE_TIERS.includes(sentTier) ? { code, name: "", tier: sentTier } : null;
}

module.exports = { SHADES, chosenShade };
