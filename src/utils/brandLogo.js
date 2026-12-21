import { BRANDS } from "../data/brands.js";

const key = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");

// The logo for a listing, found by how its vendor wrote the brand, else by how the product name starts. Null when unknown.
export function brandLogo(brand, name) {
  const written = key(brand);
  const byBrand = BRANDS.find((b) => b.match.includes(written));
  if (byBrand) return byBrand.logo;
  const product = key(name);
  const byName = product && BRANDS.find((b) => b.match.some((m) => product === m || product.startsWith(`${m} `)));
  return byName ? byName.logo : null;
}

// Two letters to show when there is no logo: "Rungta Steel" -> "RS", "Kamdhenu" -> "KA"
export function brandInitials(name) {
  const words = key(name).split(" ").filter(Boolean);
  if (words.length === 0) return "";
  return (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase();
}
