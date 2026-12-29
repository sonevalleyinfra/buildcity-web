// The jobs the home price calculator works out, with their drawings (24px grid, one brand-coloured detail,
// like serviceIcons.jsx). The sums are in utils/materialEstimate.js.
import { HINDI } from "./hindiWords";

export const WORKS = [
  { key: "house", name: "Full house", hindi: HINDI.house },
  { key: "slab", name: "Roof slab", hindi: HINDI.slab },
  { key: "wall", name: "Brick wall", hindi: HINDI.wall },
  { key: "plaster", name: "Plaster", hindi: HINDI.plaster },
  { key: "floor", name: "Floor", hindi: HINDI.floor },
  { key: "paint", name: "Painting", hindi: HINDI.painting },
];

const DETAIL = "text-brand-600";

const DRAWINGS = {
  house: (
    <>
      <path d="M4 11v9h16v-9" />
      <path d="M2.5 11.5 12 4l9.5 7.5" />
      <path className={DETAIL} stroke="currentColor" d="M9.5 20v-5.5h5V20" />
    </>
  ),
  slab: (
    <>
      <path d="M3 8.5 12 5l9 3.5v4L12 16l-9-3.5z" />
      <path d="M3 8.5 12 12l9-3.5M12 12v4" />
      <path className={DETAIL} stroke="currentColor" d="M5.5 14v5.5M18.5 14v5.5M12 16.5V20" />
    </>
  ),
  wall: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="1" />
      <path d="M3.5 9.5h17M3.5 14.5h17M9 4.5v5M15 4.5v5M9 14.5v5M15 14.5v5" />
      <path className={DETAIL} stroke="currentColor" d="M6.2 9.5v5M12 9.5v5M17.8 9.5v5" />
    </>
  ),
  plaster: (
    <>
      <path d="M4 12.5 14.5 4.8 20 12.5z" />
      <path className={DETAIL} stroke="currentColor" d="M12.5 12.5v2.2a1.8 1.8 0 0 0 3.6 0v-.6M14.3 16.5V20" />
      <path d="M3.5 20h5" />
    </>
  ),
  floor: (
    <>
      <path d="M12 4 21 12l-9 8-9-8z" />
      <path className={DETAIL} stroke="currentColor" d="m7.5 8 9 8M16.5 8l-9 8" />
    </>
  ),
  paint: (
    <>
      <rect x="3.5" y="3.5" width="14" height="5.5" rx="1.5" />
      <path d="M17.5 6.2h3v5.3H12V14" />
      <rect className={DETAIL} stroke="currentColor" x="10.2" y="14" width="3.6" height="6.5" rx="1.2" />
    </>
  ),
};

export function WorkIcon({ work, className = "h-7 w-7" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" focusable="false">
      {DRAWINGS[work]}
    </svg>
  );
}
