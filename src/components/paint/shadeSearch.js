// Finding a colour among those of the shade card
import { PAINT_SHADES, SHADE_FAMILIES } from "../../data/paintShades.js";

// What people call it, worked out from how it looks: the names on the card ("Old Ink Pen") don't say it.
export function colourWords(hex) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  const high = Math.max(r, g, b);
  const span = high - Math.min(r, g, b);
  const strong = high && span / high;
  const light = high - span / 2;
  const hue = 60 * (!span ? 0 : high === r ? ((g - b) / span + 6) % 6 : high === g ? (b - r) / span + 2 : (r - g) / span + 4);

  if (strong < 0.1 || (strong < 0.2 && light > 0.75 && hue > 20 && hue < 70)) return light > 0.78 ? "white off-white cream safed" : "grey gray";
  if (hue < 12 || hue >= 345) return light > 0.65 ? "pink gulabi" : "red maroon laal lal";
  if (hue < 20) return light > 0.7 ? "pink gulabi" : "orange narangi";
  if (hue < 35) return light > 0.7 ? "peach cream beige" : strong > 0.45 ? "orange narangi" : "brown beige bhura";
  if (hue < 70) return "yellow peela";
  if (hue < 185) return "green hara";
  if (hue < 230) return "blue neela";
  return hue < 315 || light < 0.5 ? "purple violet baingani" : "pink gulabi";
}

const plain = (text) => text.toLowerCase().replace(/['’]/g, "");
const textOf = new Map(PAINT_SHADES.map((s) => [s.code, plain(`${s.code} ${s.code.replace(" ", "")} ${s.name} ${colourWords(s.hex)}`)]));

/** shades: those to look through. text: a code, a name or a colour in English or Hindi; family: one of SHADE_FAMILIES or "". */
export function findShades(shades, { text = "", family = "" }) {
  const words = plain(text).split(/\s+/).filter(Boolean);
  return shades.filter((s) => (!SHADE_FAMILIES.includes(family) || s.family === family) && words.every((word) => textOf.get(s.code).includes(word)));
}
