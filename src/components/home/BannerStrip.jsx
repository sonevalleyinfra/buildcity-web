import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useStorefront } from "../../context/AdminContext";
import BannerPicture from "./BannerPicture";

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
          <BannerPicture
            banner={b} sizes={shown.length > 1 ? "(min-width: 1152px) 550px, (min-width: 768px) 48vw, 88vw" : "(min-width: 1152px) 1104px, 100vw"}
            onError={(e) => { e.currentTarget.closest("a").hidden = true; }}
          />
        </Link>
      ))}
    </section>
  );
}
