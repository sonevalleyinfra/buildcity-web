/**
 * The cart line for a pack, or for a single unit, of an ordinary product (not TMT, sand, gitti or paint by the tin).
 * pack comes from generateProductPacks(). The id tells the server which pack it is.
 */
export function makePackCartItem(product, pack, diameter = null) {
  const isPack = pack.qty > 1;
  const baseName = diameter && !product.name.toLowerCase().includes(diameter.toLowerCase()) ? `${product.name} (${diameter})` : product.name;
  const lineId = diameter ? `${product.id}-${diameter}` : product.id;
  return {
    id: isPack ? `${lineId}-pack-${pack.qty}` : lineId,
    productId: product.id,
    name: isPack ? `${baseName} (${pack.label})` : baseName,
    // Finds the same pack when the customer switches district
    ...(isPack ? { baseName, masterProductId: product.masterProductId || null } : {}),
    brand: product.brand,
    img: product.images?.[0] || product.image || product.imageUrl || "",
    price: pack.price,
    basePrice: pack.price,
    mrp: pack.mrp,
    packLabel: pack.label,
    packQty: pack.qty,
    unit: pack.unitName,
    vendorId: product.vendorId,
    vendorName: product.vendorName,
    diameter: diameter || undefined,
  };
}
