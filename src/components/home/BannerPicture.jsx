import { ChevronRightIcon } from "../ui/Icons";
import { cldImage, cldSrcSet } from "../../utils/cloudinary";

const WIDTHS = [640, 960, 1280, 1920];
const tidy = (text) => String(text || "").trim();

/**
 * A banner's picture with its words over the lower edge, for a frame with "relative overflow-hidden" and the shape 5:2.
 * The admin's preview uses it too, so it shows what customers get. The other props go to the picture.
 */
export default function BannerPicture({ banner, ...img }) {
  const url = banner.imageUrl || banner.img;
  const title = tidy(banner.title);
  const tag = tidy(banner.tag);
  const hasWords = Boolean(title || tag);
  return (
    <>
      <img decoding="async" src={cldImage(url, 1280)} srcSet={cldSrcSet(url, WIDTHS)} alt={hasWords ? "" : "Offer"} className="h-full w-full object-cover" {...img} />
      {hasWords && (
        <span className="@container absolute inset-x-0 bottom-0 block">
          <span className="flex items-center justify-between gap-2 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-3 pb-2.5 pt-7 @xl:px-6 @xl:pb-3.5">
            <span className="flex min-w-0 items-center gap-1.5 @xl:gap-3">
              {tag && <span className="shrink-0 rounded-md bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white @xl:px-3 @xl:py-1 @xl:text-xs">{tag}</span>}
              {title && <span className="truncate text-xs font-semibold leading-tight text-white @xl:text-lg">{title}</span>}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white py-1.5 pl-3 pr-2 text-xs font-semibold text-navy-950 @xl:py-2 @xl:pl-4 @xl:pr-3 @xl:text-sm">
              {/book/i.test(`${tag} ${title}`) ? "Book now" : "Explore"}
              <ChevronRightIcon className="h-3.5 w-3.5" strokeWidth={2.6} />
            </span>
          </span>
        </span>
      )}
    </>
  );
}
