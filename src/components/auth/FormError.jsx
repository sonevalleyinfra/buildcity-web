export default function FormError({ children }) {
  if (!children) return null;
  return (
    <div role="alert" className="bc-fade-in rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm leading-relaxed text-rose-700">
      {children}
    </div>
  );
}
