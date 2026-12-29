import { cleanProductImage } from "../../utils/productImage";

/** The picture of a product or listing, and what to show when it can't be loaded */
export const productPicture = (p) => ({ src: cleanProductImage(p), fallback: cleanProductImage(null, p.categoryName, p.name) });
