// "Load more" control for cursor-paginated lists (orders, customers)
export default function LoadMoreButton({ hasMore, loading, onClick, label = "Load older orders", shown, total }) {
  if (!hasMore) {
    return shown > 0 && total > 0 ? (
      <p className="py-3 text-center text-[13px] text-slate-600">Showing all {total}</p>
    ) : null;
  }

  return (
    <div className="flex flex-col items-center gap-1.5 py-4">
      <button
        type="button"
        onClick={onClick}
        disabled={loading}
        className="h-11 cursor-pointer rounded-xl bg-white px-5 text-sm font-semibold text-navy-950 ring-1 ring-inset ring-cement-200 transition-colors hover:bg-cement-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? "Loading…" : label}
      </button>
      {shown > 0 && total > 0 && (
        <span className="text-[13px] text-slate-600 tabular-nums">
          Showing {Math.min(shown, total)} of {total}
        </span>
      )}
    </div>
  );
}
