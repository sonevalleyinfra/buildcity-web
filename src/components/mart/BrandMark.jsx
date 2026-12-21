import { brandInitials, brandLogo } from "../../utils/brandLogo";

/** A brand's logo in a circle, or its first letters when we have no logo. Decorative: the name is always beside it. */
export default function BrandMark({ product, className = "h-10 w-10" }) {
  const logo = brandLogo(product.brand, product.name);
  return (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-slate-200 ${className}`}>
      {logo ? (
        <img src={logo} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <span className="text-xs font-semibold text-slate-600">{brandInitials(product.brand || product.name)}</span>
      )}
    </span>
  );
}
