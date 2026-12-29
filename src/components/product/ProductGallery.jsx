import { useRef, useState } from "react";
import PhotoZoom from "./PhotoZoom";
import { ChevronLeftIcon, ChevronRightIcon } from "../ui/Icons";
import { cldImage, cldSrcSet } from "../../utils/cloudinary";
import { cleanProductImage } from "../../utils/productImage";

const WIDTHS = [480, 720, 960, 1280];
const ARROW =
  "absolute top-1/2 hidden h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white text-navy-950 opacity-0 shadow-md transition-opacity group-hover:opacity-100 focus-visible:opacity-100 disabled:hidden lg:flex";

/**
 * The photos of a product: swipe through them, tap one to look closer. dimmed: it can't be bought now.
 * A photo that can't be loaded is left out. When none is left, the picture of the material is shown.
 */
export default function ProductGallery({ photos, name, category, dimmed = false }) {
  const [missing, setMissing] = useState([]);
  const own = photos.filter((url) => !missing.includes(url));
  const list = own.length > 0 ? own : [cleanProductImage(null, category, name)];
  const row = useRef(null);
  const [at, setAt] = useState(0);
  const [zoomFrom, setZoomFrom] = useState(null);

  const leaveOut = (url) => setMissing((before) => (before.includes(url) ? before : [...before, url]));
  const show = (i, behavior = "smooth") => row.current.scrollTo({ left: i * row.current.clientWidth, behavior });
  const closeZoom = (last) => {
    setZoomFrom(null);
    show(last, "instant");
  };

  return (
    <div className="lg:flex lg:flex-row-reverse lg:gap-3">
      <div className="group relative -mx-4 overflow-hidden bg-cement-100 sm:mx-0 sm:rounded-3xl lg:min-w-0 lg:flex-1">
        <div
          ref={row} onScroll={() => setAt(Math.round(row.current.scrollLeft / row.current.clientWidth))}
          className="no-scrollbar flex aspect-square max-h-[52svh] w-full snap-x snap-mandatory overflow-x-auto lg:max-h-none"
        >
          {list.map((url, i) => (
            <button
              key={url} type="button" onClick={() => setZoomFrom(i)}
              aria-label={list.length > 1 ? `Look closer at photo ${i + 1} of ${list.length}` : "Look closer at the photo"}
              className="flex h-full w-full shrink-0 snap-center cursor-zoom-in items-center justify-center focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand-600 lg:p-6"
            >
              <img
                src={cldImage(url, 960)} srcSet={cldSrcSet(url, WIDTHS)} sizes="(min-width: 1024px) 44vw, 100vw" alt="" draggable={false}
                loading={i === 0 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : "auto"} decoding="async"
                className={`h-full w-full select-none object-contain mix-blend-multiply ${dimmed ? "opacity-60 grayscale" : ""}`}
                onError={() => leaveOut(url)}
              />
            </button>
          ))}
        </div>
        {list.length > 1 && (
          <>
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5 lg:hidden" aria-hidden="true">
              {list.map((url, i) => <span key={url} className={`h-1.5 rounded-full transition-all duration-200 ${i === at ? "w-5 bg-navy-950" : "w-1.5 bg-navy-950/25"}`} />)}
            </div>
            <button type="button" onClick={() => show(at - 1)} disabled={at === 0} aria-label="Previous photo" className={`${ARROW} left-3`}><ChevronLeftIcon className="h-5 w-5" /></button>
            <button type="button" onClick={() => show(at + 1)} disabled={at === list.length - 1} aria-label="Next photo" className={`${ARROW} right-3`}><ChevronRightIcon className="h-5 w-5" /></button>
          </>
        )}
      </div>

      {list.length > 1 && (
        <ul className="hidden w-16 shrink-0 space-y-2 lg:block">
          {list.map((url, i) => (
            <li key={url}>
              <button
                type="button" onClick={() => show(i)} aria-label={`Photo ${i + 1}`} aria-current={i === at || undefined}
                className={`block aspect-square w-full cursor-pointer overflow-hidden rounded-xl bg-cement-100 p-1 transition-shadow ${i === at ? "ring-2 ring-navy-950" : "hover:ring-1 hover:ring-slate-400"}`}
              >
                <img src={cldImage(url, 160)} alt="" loading="lazy" onError={() => leaveOut(url)} className="h-full w-full object-contain mix-blend-multiply" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {zoomFrom !== null && <PhotoZoom photos={list} name={name} start={zoomFrom} onClose={closeZoom} />}
    </div>
  );
}
