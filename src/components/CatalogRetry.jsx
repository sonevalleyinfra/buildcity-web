import { useStorefront } from "../context/AdminContext";
import EmptyState from "./ui/EmptyState";
import { AlertIcon } from "./ui/Icons";

// Shown instead of "no products" when the products could not be loaded at all
export default function CatalogRetry() {
  const { retryCatalog } = useStorefront();
  return (
    <div role="alert" className="rounded-2xl bg-white ring-1 ring-slate-200/80">
      <EmptyState
        icon={AlertIcon}
        title="Products couldn't be loaded"
        description="This is a problem on our side or with your connection. We keep trying, or you can try again now."
        actionLabel="Try again"
        onAction={retryCatalog}
      />
    </div>
  );
}
