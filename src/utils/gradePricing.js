// Adhesive & grout products priced by grade (e.g. 305, 307, 315, 325, 335).
const MAX_GRADE_PRICE = 1000000;

const plain = (value) => {
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return {};
    }
  }
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
};

const paise = (n) => Math.round(Number(n) * 100) / 100;

/** Grades the admin ticked for this master product. Empty when single-grade or not configured. */
export function offeredGrades(master) {
  const grades = plain(master?.customPacks).availableGrades;
  if (!Array.isArray(grades) || grades.length === 0) return [];
  return [...new Set(grades.map((g) => String(g || "").trim()).filter(Boolean))];
}

/** Shop's per-grade prices, or null for a single-price listing. */
export function readGradeRates(customPacks) {
  const grades = plain(plain(customPacks).gradeRates).grades;
  if (!Array.isArray(grades) || grades.length === 0) return null;
  return {
    grades: grades
      .map((g) => ({
        grade: String(g?.grade || "").trim(),
        price: Number(g?.price) || 0,
        mrp: Number(g?.mrp) || 0,
        active: g?.active !== false,
      }))
      .filter((g) => g.grade),
  };
}

export const sellableGrades = (gradeData) => (gradeData?.grades || []).filter((g) => g.active && g.price > 0);

export const findGrade = (gradeData, grade) =>
  sellableGrades(gradeData).find((g) => g.grade.toLowerCase() === String(grade || "").trim().toLowerCase()) || null;

export const cheapestGrade = (gradeData) =>
  sellableGrades(gradeData).reduce((low, g) => (!low || g.price < low.price ? g : low), null);

export function validateGradeRates(input, allowedGrades) {
  const sent = plain(input).grades;
  if (!Array.isArray(sent) || sent.length === 0) return { error: "Enter a price for at least one grade." };
  const allowed = new Set((allowedGrades || []).map((g) => String(g || "").trim().toLowerCase()));
  const grades = [];
  for (const row of sent) {
    const grade = String(row?.grade || "").trim();
    if (!grade) continue;
    if (allowed.size > 0 && !allowed.has(grade.toLowerCase())) {
      return { error: `Grade "${grade}" is not offered on this product. Please refresh and try again.` };
    }
    if (grades.some((g) => g.grade.toLowerCase() === grade.toLowerCase())) {
      return { error: `Grade ${grade} is listed twice.` };
    }
    const active = row.active !== false;
    const price = paise(row.price || 0);
    const mrp = paise(row.mrp || 0);
    if (active) {
      if (!(price > 0) || price > MAX_GRADE_PRICE) return { error: `Enter your price for grade ${grade}, or untick it.` };
      if (!(mrp > 0) || mrp > MAX_GRADE_PRICE) return { error: `Enter the MRP for grade ${grade}.` };
      if (price > mrp) return { error: `Your price for grade ${grade} cannot be more than its MRP.` };
    }
    grades.push({ grade, price, mrp, active });
  }
  if (!grades.some((g) => g.active && g.price > 0)) {
    return { error: "Keep at least one grade on sale." };
  }
  return { value: { grades } };
}
