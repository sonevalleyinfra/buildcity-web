import { ProductThumb } from "./ProductsTab";
import { Sheet, Button, ApprovalBadge, Spinner } from "../ui/primitives";
import { listingStatus } from "../utils/listingState";
import TmtRateForm from "../../../components/tmt/TmtRateForm";

/** Edit sheet for a listing priced by size: TMT, sand and gitti by rate, paint by the tin (`form` is its form) */
export default function TmtListingSheet({ product, draft, form: Form = TmtRateForm, saveLabel = "Save rates", notice, image, onChange, onClose, onSubmit, isSaving }) {
  return (
    <Sheet
      open
      onClose={onClose}
      title={product.name}
      subtitle={[product.brand, product.grade].filter(Boolean).join(" · ")}
      leading={<ProductThumb src={image.src} fallback={image.fallback} alt="" className="h-10 w-10" />}
      fullHeightMobile
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose} className="flex-1 sm:flex-none">
            Cancel
          </Button>
          <Button type="submit" form="tmt-listing-form" disabled={isSaving} className="flex-1">
            {isSaving ? (
              <>
                <Spinner />
                Saving
              </>
            ) : (
              saveLabel
            )}
          </Button>
        </div>
      }
    >
      <form id="tmt-listing-form" onSubmit={onSubmit} className="space-y-4 px-4 py-4 sm:px-5">
        <div className="flex items-center gap-2">
          <ApprovalBadge status={listingStatus(product)} />
          {notice && <p className="text-xs font-medium text-amber-700">{notice}</p>}
        </div>
        <Form value={draft} onChange={onChange} />
      </form>
    </Sheet>
  );
}
