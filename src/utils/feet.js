// Lengths the way they are said on site: feet and inches. In the program a length is one number, in feet.

/** { feet, inches } of a length, whole inches */
export function splitFeet(length) {
  const n = Number(length);
  if (!Number.isFinite(n) || n < 0) return { feet: 0, inches: 0 };
  const inches = Math.round(n * 12);
  return { feet: Math.floor(inches / 12), inches: inches % 12 };
}

/** What two typed fields say, in feet: "12", "6" is 12.5. Both empty gives "" */
export function joinFeet(feet, inches) {
  const [f, i] = [feet, inches].map((v) => String(v ?? "").trim());
  if (!f && !i) return "";
  return Math.round(((Number(f) || 0) + (Number(i) || 0) / 12) * 10000) / 10000;
}

/** "12 ft 6 in" */
export function feetText(length) {
  const { feet, inches } = splitFeet(length);
  if (inches === 0) return `${feet} ft`;
  return feet === 0 ? `${inches} in` : `${feet} ft ${inches} in`;
}

/** "4.5 in" */
export const inchesText = (inches) => `${Number(inches)} in`;
