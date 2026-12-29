import { useState } from "react";
import { cldImage, cldSrcSet } from "../../utils/cloudinary";
import { cleanProductImage } from "../../utils/productImage";

/** A product's photo in the size the screen needs (widths, sizes), or a picture of its material when the photo can't be loaded */
export default function ProductPhoto({ product, widths, ...img }) {
  const [broken, setBroken] = useState(null);
  const own = cleanProductImage(product);
  const photo = broken === own ? cleanProductImage(null, product.categoryName || product.category, product.name) : own;
  return <img alt="" loading="lazy" decoding="async" src={cldImage(photo, widths.at(-1))} srcSet={cldSrcSet(photo, widths)} onError={() => setBroken(own)} {...img} />;
}
