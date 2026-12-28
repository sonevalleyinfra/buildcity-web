import { useEffect, useRef } from "react";
import { GridIcon } from "./ui/Icons";
import { cldImage } from "../utils/cloudinary";
import { cleanProductImage } from "../utils/productImage";

/**
 * The materials on sale, as pictures to switch between. groups: from utils/browse.js; chosen: a group's key, or null for all.
 * A material without a picture of its own shows its first product.
 */
export default function CategoryTabs({ groups, chosen, onChoose }) {
  const row = useRef(null);

  // Arriving by a link, or on a small phone: the chosen one may be off the side
  useEffect(() => {
    const tab = row.current?.querySelector("[aria-pressed=true]");
    if (!tab) return;
    const { offsetLeft, offsetWidth } = tab;
    const { scrollLeft, clientWidth } = row.current;
    if (offsetLeft < scrollLeft || offsetLeft + offsetWidth > scrollLeft + clientWidth) row.current.scrollTo({ left: offsetLeft - 16 });
  }, [chosen, groups.length]);

  const tabs = [
    { key: null, name: "All", art: <GridIcon className="h-7 w-7 text-navy-950" /> },
    ...groups.map((g) => ({
      key: g.key,
      name: g.name,
      art: g.img ? (
        <img src={g.img} alt="" width="64" height="64" className="h-[62px] w-[62px] object-contain mix-blend-multiply lg:h-[76px] lg:w-[76px]" />
      ) : (
        <img src={cldImage(cleanProductImage(g.products[0]), 240)} alt="" width="76" height="76" className="h-full w-full object-cover" />
      ),
    })),
  ];
  return (
    <div ref={row} role="group" aria-label="Categories" className="no-scrollbar relative -mx-4 flex items-start gap-2 overflow-x-auto px-4 py-0.5 sm:-mx-6 sm:gap-3 sm:px-6 lg:mx-0 lg:gap-4 lg:px-0.5">
      {tabs.map((t) => (
        <button
          key={t.key || "all"}
          type="button"
          aria-pressed={chosen === t.key}
          onClick={() => onChoose(t.key ? t.name : "All")}
          className="group w-[68px] shrink-0 cursor-pointer select-none text-center text-xs font-medium leading-tight text-slate-700 transition-transform active:scale-[0.97] aria-pressed:font-semibold aria-pressed:text-navy-950 lg:w-[92px] lg:text-[13px]"
        >
          <span className="mb-1.5 flex h-[68px] w-full items-center justify-center overflow-hidden rounded-2xl bg-cement-100 transition-shadow group-hover:bg-cement-200 group-aria-pressed:shadow-[inset_0_0_0_2px_var(--color-navy-950)] lg:h-[92px]">
            {t.art}
          </span>
          {t.name}
        </button>
      ))}
    </div>
  );
}
