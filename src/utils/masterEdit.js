// The parts of an admin's master product edit that also show on every vendor's listing of it.
// The listing's own id, price, MRP, stock and packs are the vendor's and must never come from the edit.
export function masterFieldsForListing(edit) {
  if (!edit) return {};
  const fields = {};
  for (const key of ["name", "brand", "categoryId", "categoryName", "type", "grade", "unit", "imageUrl"]) {
    if (edit[key]) fields[key] = edit[key];
  }
  for (const key of ["subCategoryId", "subCategoryName", "description"]) {
    if (edit[key] !== undefined) fields[key] = edit[key];
  }
  if (edit.images) fields.images = edit.images;
  else if (edit.imageUrl) fields.images = edit.imageUrl.split(",").map((s) => s.trim()).filter(Boolean);
  if (Number(edit.suggestedPrice) > 0) fields.suggestedPrice = Number(edit.suggestedPrice);
  return fields;
}
