import ProductCard from "../ProductCard";

// One product grid for every shop page: photos run to the edge, and the space between rows separates the cards
export const PRODUCT_GRID = "grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4 lg:gap-y-9 xl:grid-cols-5";

export default function ProductGrid({ products, className = PRODUCT_GRID }) {
  return (
    <div className={className}>
      {products.map((p) => <ProductCard key={p.id} product={p} />)}
    </div>
  );
}
