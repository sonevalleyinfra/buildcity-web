import ProductCard from "../ProductCard";
import SectionHeader from "./SectionHeader";

/** A row of products that scrolls sideways on phones and is one grid row on a computer */
export default function ProductShelf({ title, products, linkTo, linkLabel, className = "" }) {
  if (products.length === 0) return null;
  return (
    <section className={className}>
      <SectionHeader title={title} linkTo={linkTo} linkLabel={linkLabel} />
      <ul className="no-scrollbar -mx-4 mt-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 sm:-mx-6 sm:scroll-px-6 sm:gap-4 sm:px-6 lg:mx-0 lg:mt-6 lg:grid lg:grid-cols-5 lg:px-0">
        {products.map((p) => (
          <li key={p.id} className="w-[43vw] shrink-0 snap-start sm:w-48 lg:w-auto"><ProductCard product={p} /></li>
        ))}
      </ul>
    </section>
  );
}
