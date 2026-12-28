import { useLayoutEffect, useRef, useState } from "react";
import ZoomablePhoto from "./ZoomablePhoto";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from "../ui/Icons";
import useBackCloses from "../ui/useBackCloses";
import { cldImage } from "../../utils/cloudinary";

const ARROW =
  "absolute top-1/2 z-10 hidden h-12 w-12 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white text-navy-950 shadow-lg ring-1 ring-cement-200 transition-colors hover:bg-cement-100 disabled:opacity-30 lg:flex";

/** The photos over the whole screen, starting with the one that was tapped */
export default function PhotoZoom({ photos, name, start, onClose }) {
  const dialog = useRef(null);
  const row = useRef(null);
  const [at, setAt] = useState(start);
  const [zoomed, setZoomed] = useState(false);
  useBackCloses(true, () => onClose(at));

  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    row.current.scrollTo({ left: start * row.current.clientWidth, behavior: "instant" });
    return () => element.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A photo that is left goes back to its normal size, so the row has to move again too
  const onScroll = () => {
    const now = Math.round(row.current.scrollLeft / row.current.clientWidth);
    if (now !== at) setZoomed(false);
    setAt(now);
  };
  const show = (i) => row.current.scrollTo({ left: i * row.current.clientWidth, behavior: "smooth" });
  const onKeyDown = (e) => {
    if (e.key === "ArrowRight" && at < photos.length - 1) show(at + 1);
    if (e.key === "ArrowLeft" && at > 0) show(at - 1);
  };

  return (
    <dialog
      ref={dialog} aria-label={`Photos of ${name}`} data-storefront tabIndex={-1} onKeyDown={onKeyDown}
      onCancel={(e) => {
        e.preventDefault();
        onClose(at);
      }}
      className="bc-fade-in fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-white p-0 outline-none"
    >
      <div
        ref={row}
        onScroll={onScroll}
        className={`no-scrollbar flex h-full w-full snap-x snap-mandatory ${zoomed ? "overflow-x-hidden" : "overflow-x-auto"}`}
      >
        {photos.map((url, i) => (
          <ZoomablePhoto
            key={url} active={i === at} onZoom={i === at ? setZoomed : undefined}
            small={cldImage(url, 960)} large={cldImage(url, 1600)} alt={photos.length > 1 ? `${name}, photo ${i + 1} of ${photos.length}` : name}
          />
        ))}
      </div>

      <button
        type="button" onClick={() => onClose(at)} aria-label="Close" autoFocus
        className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-cement-100 text-navy-950 transition-colors hover:bg-cement-200"
      >
        <CloseIcon className="h-5 w-5" />
      </button>
      {photos.length > 1 && (
        <>
          <p className="absolute left-4 top-[max(1.35rem,calc(env(safe-area-inset-top)+0.6rem))] text-sm font-medium text-slate-600 tabular-nums">{at + 1} of {photos.length}</p>
          <button type="button" onClick={() => show(at - 1)} disabled={at === 0} aria-label="Previous photo" className={`${ARROW} left-6`}><ChevronLeftIcon className="h-6 w-6" /></button>
          <button type="button" onClick={() => show(at + 1)} disabled={at === photos.length - 1} aria-label="Next photo" className={`${ARROW} right-6`}><ChevronRightIcon className="h-6 w-6" /></button>
        </>
      )}
      {!zoomed && <p className="pointer-events-none absolute inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] text-center text-[13px] text-slate-600 pointer-fine:hidden">Pinch or double tap to look closer</p>}
    </dialog>
  );
}
