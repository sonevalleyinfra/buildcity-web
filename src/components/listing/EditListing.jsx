import { useAdmin } from "../../context/AdminContext";
import { ApprovalBadge } from "../../pages/vendor/ui/primitives";
import { listingStatus } from "../../pages/vendor/utils/listingState";
import priceDoubts from "../../utils/priceDoubts";
import { changesFrom, formForListing } from "./listingKinds";
import ListingSheet from "./ListingSheet";
import { productPicture } from "./productPicture";

/** Changing what a shop sells, by the district rep or the admin. say(text): what was done. */
export default function EditListing({ listing, say, onClose }) {
  const { masterProducts, updateVendorProductListing, saveListingRates } = useAdmin();
  const { kind, start } = formForListing(listing);

  const save = async (value) => {
    const changes = changesFrom(kind, value, listing);
    if (Object.keys(changes).length > 0) {
      await (kind === "price" ? updateVendorProductListing(listing.id, changes) : saveListingRates(listing.id, changes));
      say(`Saved for ${listing.vendorName}.`);
    }
    onClose();
  };
  return (
    <ListingSheet
      kind={kind} start={start} product={listing} listing={listing} shop={listing.vendorName} image={productPicture(listing)} action="Save changes"
      status={<ApprovalBadge status={listingStatus(listing)} />} notices={priceDoubts(listing, masterProducts.find((m) => m.id === listing.masterProductId))}
      onSend={save} onClose={onClose}
    />
  );
}
