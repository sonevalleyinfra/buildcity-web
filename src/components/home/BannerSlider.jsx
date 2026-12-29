import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import BannerPicture from "./BannerPicture";
import { ChevronLeftIcon, ChevronRightIcon } from "../ui/Icons";
import { useStorefront } from "../../context/AdminContext";

const NEXT_MS = 5000;
const SWIPE_PX = 40;
const ARROW =
  "absolute top-1/2 z-20 hidden h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/90 text-navy-950 opacity-0 shadow-md transition-opacity hover:bg-white focus-visible:opacity-100 group-hover:opacity-100 pointer-fine:flex";

/**
 * The admin's banners at the top of the landing page, one at a time. They change by themselves, but not under a pointer and
 * not once the visitor has chosen one. Behind them, and in their place when there is none, is a panel with words.
 */
export default function BannerSlider() {
  const { banners } = useStorefront();
  const [broken, setBroken] = useState([]);
  const [chosen, setChosen] = useState(0);
  const [held, setHeld] = useState(false);
  const [taken, setTaken] = useState(false);
  const [ready, setReady] = useState(false); // the first picture is in, so the others can follow
  const from = useRef(null); // where the finger or the mouse went down
  const swiped = useRef(false); // until the click that ends a swipe with the mouse has passed

  const shown = useMemo(
    () => banners.filter((b) => b.isActive !== false && (b.imageUrl || b.img) && !broken.includes(b.id)).sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0)),
    [banners, broken]
  );
  const count = shown.length;
  const at = count > 0 ? chosen % count : 0;

  useEffect(() => {
    if (count < 2 || held || taken || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const timer = setInterval(() => !document.hidden && setChosen((n) => (n + 1) % count), NEXT_MS);
    return () => clearInterval(timer);
  }, [count, held, taken]);

  const choose = (i) => {
    setTaken(true);
    setChosen((i + count) % count);
  };
  const letGo = () => { from.current = null; };
  const move = (e) => {
    if (from.current === null || count < 2) return;
    const by = e.clientX - from.current;
    if (Math.abs(by) < SWIPE_PX) return;
    letGo();
    swiped.current = true;
    choose(by < 0 ? at + 1 : at - 1);
  };

  return (
    <section
      aria-label="Offers and news"
      className="group relative aspect-[5/2] touch-pan-y select-none overflow-hidden rounded-2xl bg-slate-200"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => { setHeld(false); letGo(); }}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      onPointerDown={(e) => { from.current = e.clientX; swiped.current = false; }}
      onPointerMove={move}
      onPointerUp={() => { letGo(); setTimeout(() => { swiped.current = false; }); }}
      onPointerCancel={letGo}
      onDragStart={(e) => e.preventDefault()}
      // A swipe with the mouse ends in a click, which is not a tap on the banner
      onClickCapture={(e) => { if (swiped.current) { e.preventDefault(); e.stopPropagation(); } }}
    >
      {/* A picture that comes quickly covers it before it is seen */}
      <Link to="/categories" inert={count > 0} className="bc-fade-in absolute inset-0 flex flex-col justify-center gap-1 bg-navy-950 px-5 [animation-delay:400ms] sm:gap-3 sm:px-12">
        <span className="max-w-[16rem] text-lg font-semibold leading-tight tracking-tight text-white sm:max-w-md sm:text-4xl">Building material, delivered to your site</span>
        <span className="text-xs text-slate-300 sm:text-base">Cement, steel, sand, paint and more</span>
      </Link>

      {shown.map((b, i) => (i === at || ready) && (
        <Link
          key={b.id}
          to={b.targetUrl || b.link || "/categories"}
          inert={i !== at}
          // The new banner fades in over the last one, which leaves when it is covered
          className={`absolute inset-0 motion-reduce:transition-none ${i === at ? "z-10 transition-opacity duration-700 ease-out" : "opacity-0 transition-opacity delay-700 duration-0"}`}
        >
          <BannerPicture
            banner={b} sizes="(min-width: 1152px) 1104px, 100vw" fetchPriority={i === at ? "high" : "low"} decoding={i === at ? "sync" : "async"}
            onLoad={() => setReady(true)} onError={() => setBroken((list) => [...list, b.id])}
          />
        </Link>
      ))}

      {count > 1 && (
        <>
          <button type="button" onClick={() => choose(at - 1)} aria-label="Previous banner" className={`${ARROW} left-3`}><ChevronLeftIcon className="h-4 w-4" strokeWidth={3} /></button>
          <button type="button" onClick={() => choose(at + 1)} aria-label="Next banner" className={`${ARROW} right-3`}><ChevronRightIcon className="h-4 w-4" strokeWidth={3} /></button>
          <div className="absolute right-2.5 top-2.5 z-20 flex items-center gap-1.5 rounded-full border border-white/20 bg-black/35 px-2.5 py-1 backdrop-blur-md sm:right-3.5 sm:top-3.5">
            {shown.map((b, i) => (
              <button
                key={b.id} type="button" onClick={() => choose(i)} aria-label={`Banner ${i + 1} of ${count}`} aria-current={i === at || undefined}
                className={`relative h-1.5 cursor-pointer rounded-full transition-[width,background-color] duration-300 before:absolute before:-inset-x-[3px] before:-inset-y-3 ${i === at ? "w-5 bg-white" : "w-1.5 bg-white/50 hover:bg-white/80"}`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
