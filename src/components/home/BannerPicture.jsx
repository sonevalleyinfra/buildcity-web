import { cldImage, cldSrcSet } from "../../utils/cloudinary";

const WIDTHS = [640, 960, 1280, 1920];
const tidy = (text) => String(text || "").trim();

/**
 * A banner's picture with its words over the lower edge, for a frame with "relative overflow-hidden" and the shape 5:2.
 * The admin's preview uses it too, so it shows what customers get. sizes and onError: of the picture.
 */
export default function BannerPicture({ banner, sizes, onError }) {
  const url = banner.imageUrl || banner.img;
  const title = tidy(banner.title);
  const tag = tidy(banner.tag);
  return (
    <>
      <img
        src={cldImage(url, 960)} srcSet={cldSrcSet(url, WIDTHS)} sizes={sizes} alt={title || tag || "Offer"} loading="lazy" decoding="async"
        className="h-full w-full object-cover" onError={onError}
      />
      {(title || tag) && (
        <span className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/75 to-transparent px-4 pb-3 pt-8 text-white">
          {tag && <span className="shrink-0 rounded-md bg-brand-600 px-2 py-0.5 text-xs font-semibold">{tag}</span>}
          {title && <span className="truncate text-[15px] font-semibold leading-tight">{title}</span>}
        </span>
      )}
    </>
  );
}
