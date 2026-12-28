export default function Button({
  children,
  variant = "primary",
  className = "",
  loading = false,
  disabled = false,
  ...props
}) {
  const base =
    "flex h-12 w-full items-center justify-center gap-2 rounded-xl text-[15px] font-semibold transition-colors cursor-pointer active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60";

  const variants = {
    primary: "bg-brand-600 text-white hover:bg-brand-700",
    outline: "bg-cement-100 text-navy-950 hover:bg-cement-200",
  };

  return (
    <button className={`${base} ${variants[variant]} ${className}`} disabled={disabled || loading} {...props}>
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
      {children}
    </button>
  );
}
