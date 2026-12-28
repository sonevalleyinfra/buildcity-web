import { useCallback, useEffect, useRef, useState } from "react";

const MAX_SCALE = 4;
const TAP_SCALE = 2.5;
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

/**
 * One photo that can be looked at closely: pinch or double tap on a phone, click or scroll on a computer, then drag it around.
 * active: false puts it back to its full view, for when another photo is showing.
 * small shows at once, and gives way to large when that has loaded.
 */
export default function ZoomablePhoto({ active, onZoom, small, large, alt }) {
  const box = useRef(null);
  const photo = useRef(null);
  const view = useRef({ scale: 1, x: 0, y: 0 });
  const fingers = useRef(new Map());
  const press = useRef(null); // where and when the last finger or button went down
  const lastTap = useRef(0);

  const place = useCallback((next, smooth = false) => {
    const { clientWidth: width, clientHeight: height } = box.current;
    const scale = clamp(next.scale, 1, MAX_SCALE);
    const edge = { x: (width * (scale - 1)) / 2, y: (height * (scale - 1)) / 2 };
    view.current = { scale, x: clamp(next.x, -edge.x, edge.x), y: clamp(next.y, -edge.y, edge.y) };
    photo.current.style.transition = smooth ? "transform 220ms ease-out" : "none";
    photo.current.style.transform = `translate(${view.current.x}px, ${view.current.y}px) scale(${scale})`;
    // At its full size the photo leaves sideways swipes to the row of photos; zoomed in, every finger is for the photo
    box.current.style.touchAction = scale > 1 ? "none" : "pan-x";
    box.current.style.cursor = scale > 1 ? "grab" : "zoom-in";
    onZoom?.(scale > 1);
  }, [onZoom]);

  // Zooms so that the point under the finger stays under it
  const zoomTo = (scale, clientX, clientY, smooth) => {
    const rect = box.current.getBoundingClientRect();
    const point = { x: clientX - rect.left - rect.width / 2, y: clientY - rect.top - rect.height / 2 };
    const now = view.current;
    const next = clamp(scale, 1, MAX_SCALE);
    const ratio = next / now.scale;
    place({ scale: next, x: point.x - (point.x - now.x) * ratio, y: point.y - (point.y - now.y) * ratio }, smooth);
  };
  const latestZoomTo = useRef(zoomTo);
  useEffect(() => {
    latestZoomTo.current = zoomTo;
  });

  useEffect(() => {
    if (!active) place({ scale: 1, x: 0, y: 0 });
  }, [active, place]);

  const [src, setSrc] = useState(small);
  useEffect(() => {
    if (!active || small === large) return undefined;
    const image = new Image();
    image.onload = () => setSrc(large);
    image.src = large;
    return () => {
      image.onload = null;
    };
  }, [active, small, large]);

  // React listens to the wheel passively, which would also scroll the page
  useEffect(() => {
    const element = box.current;
    const onWheel = (e) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      latestZoomTo.current(view.current.scale * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX, e.clientY);
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);

  const onPointerDown = (e) => {
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    press.current = { x: e.clientX, y: e.clientY, at: e.timeStamp, single: fingers.current.size === 1 };
    if (view.current.scale > 1 || fingers.current.size > 1) e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e) => {
    const before = fingers.current.get(e.pointerId);
    if (!before) return;
    const now = { x: e.clientX, y: e.clientY };
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    fingers.current.set(e.pointerId, now);
    if (other) {
      const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      const middle = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 };
      zoomTo(view.current.scale * (apart(now, other) / Math.max(1, apart(before, other))), middle.x, middle.y);
    } else if (view.current.scale > 1) {
      place({ ...view.current, x: view.current.x + now.x - before.x, y: view.current.y + now.y - before.y });
    }
  };

  const onPointerUp = (e) => {
    const start = press.current;
    fingers.current.delete(e.pointerId);
    if (!start?.single || e.type !== "pointerup") return;
    const isTap = Math.hypot(e.clientX - start.x, e.clientY - start.y) < 8 && e.timeStamp - start.at < 350;
    if (!isTap) return;
    const isDouble = e.timeStamp - lastTap.current < 320;
    lastTap.current = isDouble ? 0 : e.timeStamp;
    if (e.pointerType === "mouse" || isDouble) zoomTo(view.current.scale > 1 ? 1 : TAP_SCALE, e.clientX, e.clientY, true);
  };

  return (
    <div
      ref={box} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
      style={{ touchAction: "pan-x", cursor: "zoom-in" }}
      className="flex h-full w-full shrink-0 snap-center items-center justify-center overflow-hidden"
    >
      <img ref={photo} src={src} alt={alt} draggable={false} className="h-full w-full select-none object-contain will-change-transform" />
    </div>
  );
}
