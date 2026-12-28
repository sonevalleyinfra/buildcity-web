import { addressProblems } from "../../utils/addressCheck";
import useCheckedForm from "../ui/useCheckedForm";

// Saved numbers may start with +91 or 0; the form shows and sends the ten digits
const tenDigits = (phone) => String(phone || "").replace(/\D/g, "").slice(-10);
const fresh = (from) => ({ fullName: from.fullName || "", phone: tenDigits(from.phone), line: from.line || "", pincode: from.pincode || "", isDefault: Boolean(from.isDefault) });

/**
 * What is typed into <AddressForm>, kept by the page so that it can use an address the customer typed but didn't save.
 * See useCheckedForm; check() returns the address without spaces around it.
 */
export default function useAddressForm(start = {}) {
  const form = useCheckedForm(() => fresh(start), addressProblems);
  return {
    ...form,
    // showProblems: an address saved long ago may be missing something a driver needs now
    reset: (from, showProblems) => form.reset(fresh(from), showProblems),
    check() {
      const good = form.check();
      return good && { ...good, fullName: good.fullName.trim(), line: good.line.trim() };
    },
  };
}
