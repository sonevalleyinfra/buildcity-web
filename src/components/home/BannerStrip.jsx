import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useStorefront } from "../../context/AdminContext";
import { cldImage, cldSrcSet } from "../../utils/cloudinary";

const BANNER_WIDTHS = [640, 960, 1280, 1920];

/** The admin's banners, side by side to swipe through. Nothing moves by itself, and with no active banner nothing shows. */
export default function BannerStrip() {
  const { banners } = useStorefront();
  const shown = useMemo(
    () => (banners || []).filter((b) => b.isActive !== false && (b.imageUrl || b.img)).sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0)),
    [banners]
  );
  if (shown.length === 0) return null;
  // Two fit side by side on a computer; of three or more, a clear part of the third shows that there is more
  const width = ["w-full", "w-[88%] md:w-[calc(50%-0.375rem)]"][shown.length - 1] || "w-[88%] md:w-[44%]";
  return (
    <section aria-label="Offers and news" className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 no-scrollbar sm:-mx-6 sm:scroll-px-6 sm:px-6">
      {shown.map((b) => (
        <Link
          key={b.id}
          to={b.targetUrl || b.link || "/categories"}
          className={`relative aspect-[5/2] shrink-0 snap-start overflow-hidden rounded-2xl bg-cement-100 ${width}`}
        >
          <img
            src={cldImage(b.imageUrl || b.img, 960)}
            srcSet={cldSrcSet(b.imageUrl || b.img, BANNER_WIDTHS)}
            sizes={shown.length > 1 ? "(min-width: 1152px) 550px, (min-width: 768px) 48vw, 88vw" : "(min-width: 1152px) 1104px, 100vw"}
            alt={b.title?.trim() || b.tag?.trim() || "Offer"}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
            onError={(e) => { e.currentTarget.closest("a").hidden = true; }}
          />
          {(b.title?.trim() || b.tag?.trim()) && (
            <span className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/75 to-transparent px-4 pb-3 pt-8 text-white">
              {b.tag?.trim() && <span className="shrink-0 rounded-md bg-brand-600 px-2 py-0.5 text-xs font-semibold">{b.tag.trim()}</span>}
              {b.title?.trim() && <span className="truncate text-[15px] font-semibold leading-tight">{b.title.trim()}</span>}
            </span>
          )}
        </Link>
      ))}
    </section>
  );
}
