/** The cut end of a TMT bar, drawn to scale so thicknesses can be told apart at a glance */
export default function BarEnd({ mm, active = false }) {
  const size = Math.round(Math.min(36, Math.max(8, mm * 1.1)));
  return (
    <span
      aria-hidden="true"
      className={`block shrink-0 rounded-full border-2 ${active ? "border-brand-300 bg-brand-500" : "border-slate-300 bg-slate-500"}`}
      style={{ width: size, height: size }}
    />
  );
}
