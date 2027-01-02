import { sellableGrades } from "./gradePricing.js";

export const usesGradePicker = (product) =>
  Boolean(product && product.gradeRates && sellableGrades(product.gradeRates).length > 0);

export function gradesInCart(items, productId) {
  return (items || [])
    .filter((i) => (i.productId || i.id) === productId && i.selectedGrade)
    .reduce((sum, i) => sum + (Number(i.qty) || 0), 0);
}

export function makeGradeCartItem(product, row) {
  const grade = String(row.grade || "").trim();
  return {
    id: `${product.id}::grade:${grade}`,
    productId: product.id,
    name: `${product.name} (${grade})`,
    brand: product.brand,
    categoryName: product.categoryName,
    subCategoryName: product.subCategoryName,
    unit: product.unit || "20kg Bag",
    price: Number(row.price) || 0,
    mrp: Number(row.mrp) || 0,
    imageUrl: product.imageUrl,
    images: product.images,
    vendorId: product.vendorId,
    vendorName: product.vendorName,
    regionId: product.regionId,
    regionName: product.regionName,
    selectedGrade: grade,
    maxStock: Math.max(0, Number(product.stockQty) || 0),
  };
}
