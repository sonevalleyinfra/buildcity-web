import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CloseIcon } from "./Icons";
import useBackCloses from "./useBackCloses";

const EXIT_MS = 260;
const DISMISS_PX = 96;
const DISMISS_SPEED = 0.6; // px per ms

/** The box grows and shrinks smoothly when its content changes height */
function SmoothHeight({ children }) {
  const inner = useRef(null);
  const [height, setHeight] = useState("auto");
  useLayoutEffect(() => {
    const measure = () => setHeight(inner.current.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(inner.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div style={{ height }} className="sheet-height overflow-hidden">
      <div ref={inner}>{children}</div>
    </div>
  );
}

function Panel({ closing, onClose, backdropCloses, labelledBy, ownsBack, children }) {
  const ref = useRef(null);
  const drag = useRef(null);

  // The browser's own dialog keeps focus inside and the page behind it out of reach. Closing it before it leaves the
  // page gives the focus back to the button that opened it.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    const holdPage = (e) => {
      const over = e.target.closest?.("dialog");
      if (over && over !== dialog) return; // a sheet on top of this one looks after itself
      const inside = e.target !== dialog && dialog.contains(e.target);
      if (!inside || dialog.scrollHeight <= dialog.clientHeight) e.preventDefault();
    };
    window.addEventListener("wheel", holdPage, { passive: false });
    return () => {
      window.removeEventListener("wheel", holdPage);
      dialog.close();
    };
  }, []);

  useBackCloses(!closing, onClose, ownsBack);

  // On phones the on-screen keyboard covers the bottom of the page: the sheet stays above it
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const place = () => {
      const zoomed = viewport.scale > 1.01;
      const covered = zoomed ? 0 : Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      ref.current?.style.setProperty("--sheet-bottom", `${Math.round(covered)}px`);
      ref.current?.style.setProperty("--sheet-room", zoomed ? "100dvh" : `${Math.round(viewport.height)}px`);
    };
    place();
    viewport.addEventListener("resize", place);
    viewport.addEventListener("scroll", place);
    return () => {
      viewport.removeEventListener("resize", place);
      viewport.removeEventListener("scroll", place);
    };
  }, []);

  useLayoutEffect(() => {
    if (closing) ref.current.style.transform = ""; // from wherever the finger left it, down and out
  }, [closing]);

  const startDrag = (e) => {
    drag.current = { from: e.clientY, at: e.timeStamp, by: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
    ref.current.style.transition = "none";
  };
  const moveDrag = (e) => {
    if (!drag.current) return;
    drag.current.by = Math.max(0, e.clientY - drag.current.from);
    ref.current.style.transform = `translateY(${drag.current.by}px)`;
  };
  const endDrag = (e) => {
    if (!drag.current) return;
    const { by, at } = drag.current;
    drag.current = null;
    ref.current.style.transition = "";
    const thrown = by > 24 && by / Math.max(1, e.timeStamp - at) > DISMISS_SPEED;
    if (e.type === "pointerup" && (by > DISMISS_PX || thrown)) onClose();
    else ref.current.style.transform = "";
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      data-storefront
      data-closing={closing || undefined}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return; // Escape in a sheet on top of this one: React passes it on
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && backdropCloses && onClose()}
      className="slide-sheet fixed inset-x-0 top-auto m-0 w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-0 text-left shadow-[0_-8px_40px_-8px_rgba(15,23,42,0.25)] outline-none sm:inset-0 sm:m-auto sm:h-fit sm:w-[420px] sm:rounded-2xl sm:shadow-[0_32px_64px_-16px_rgba(15,23,42,0.35)]"
      tabIndex={-1}
    >
      <div
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className="flex h-8 cursor-grab touch-none items-center justify-center sm:hidden"
        aria-hidden="true"
      >
        <span className="h-1 w-10 rounded-full bg-slate-300" />
      </div>
      {/* Stays in reach while a long sheet is scrolled */}
      <div className="sticky top-8 z-10 h-0 sm:top-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute -top-5 right-3 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 sm:right-4 sm:top-4"
        >
          <CloseIcon className="h-[18px] w-[18px]" />
        </button>
      </div>
      <SmoothHeight>
        <div className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2 sm:px-7 sm:pb-7 sm:pt-7">{children}</div>
      </SmoothHeight>
    </dialog>
  );
}

/**
 * A sheet that slides up from the bottom on phones and a dialog in the middle on larger screens.
 * It closes by the button, Escape, Back, a drag down, and a tap outside (unless backdropCloses is false).
 * ownsBack: the caller keeps the sheet in the page's own address or state, so Back closes it already.
 * `labelledBy` is the id of the heading inside. The content must stay the same while `open` turns false: it is still
 * visible on its way out.
 */
export default function SlideSheet({ open, ...props }) {
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);

  useEffect(() => {
    if (open || !shown) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => setShown(false), still ? 0 : EXIT_MS);
    return () => clearTimeout(timer);
  }, [open, shown]);

  return shown ? <Panel closing={!open} {...props} /> : null;
}
