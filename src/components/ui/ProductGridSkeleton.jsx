import { PRODUCT_GRID } from "./ProductGrid";

// Loading placeholder that matches ProductCard's shape, so the grid doesn't jump when products arrive.
export default function ProductGridSkeleton({ count = 8, className = PRODUCT_GRID }) {
  return (
    <div className={className} aria-busy="true" aria-label="Loading products">
      {Array.from({ length: count }, (_, n) => (
        <div key={n}>
          <div className="bc-skeleton aspect-square w-full rounded-2xl" />
          <div className="bc-skeleton mt-3 h-6 w-1/2 rounded" />
          <div className="bc-skeleton mt-2.5 h-3.5 w-11/12 rounded" />
          <div className="bc-skeleton mt-2 h-3 w-1/3 rounded" />
        </div>
      ))}
    </div>
  );
}
