const TONES = {
  error: "border-rose-200 bg-rose-50 text-rose-700",
  notice: "border-amber-200 bg-amber-50 text-amber-900",
};

/** Why the form wasn't sent, by its button. tone "notice": nothing is wrong, it just has to wait. */
export default function FormError({ tone = "error", children }) {
  if (!children) return null;
  return (
    <div role="alert" className={`bc-fade-in rounded-xl border px-3.5 py-3 text-sm leading-relaxed ${TONES[tone]}`}>
      {children}
    </div>
  );
}
