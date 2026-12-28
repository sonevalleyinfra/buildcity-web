/** A tick that draws itself once: something is finished */
export default function DoneTick() {
  return (
    <svg viewBox="0 0 56 56" className="mx-auto h-16 w-16" fill="none" aria-hidden="true">
      <circle cx="28" cy="28" r="28" className="done-disc fill-emerald-50" />
      <circle cx="28" cy="28" r="26" className="done-ring stroke-emerald-600" strokeWidth="2.5" pathLength="1" transform="rotate(-90 28 28)" />
      <path d="M18 28.5l7 7 13.5-14.5" className="done-check stroke-emerald-600" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" pathLength="1" />
    </svg>
  );
}
