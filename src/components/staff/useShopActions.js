import { useState } from "react";
import { useAdmin } from "../../context/AdminContext";
import { useAlert } from "../../context/AlertContext";

/**
 * Approving, suspending and deleting a shop, for the district rep and the admin: what can hurt is asked first.
 * say(text): shows what was done. Returns { busy, setStatus(shop, status), remove(shop) }; busy is for ShopList.
 */
export default function useShopActions(say) {
  const { setVendorStatus, removeVendor } = useAdmin();
  const { showAlert, showConfirm } = useAlert();
  const [busy, setBusy] = useState(null);

  const save = async (shop, action, work, done, failed) => {
    if (busy) return;
    setBusy({ id: shop.id, action });
    try {
      await work();
      say(done);
    } catch (err) {
      showAlert({ title: failed, message: err.message || "Please try again.", type: "error" });
    } finally {
      setBusy(null);
    }
  };

  const setStatus = (shop, status) => {
    const change = () => save(shop, status, () => setVendorStatus(shop.id, status), status === "SUSPENDED" ? `${shop.shopName} is suspended.` : `${shop.shopName} can sell now.`, "Not saved");
    if (status !== "SUSPENDED") return change();
    return showConfirm({
      title: "Suspend this vendor?",
      message: `${shop.shopName} can't sign in and customers stop seeing its products until you approve it again.`,
      type: "warning",
      confirmText: "Suspend",
      onConfirm: change,
    });
  };

  const remove = (shop) =>
    showConfirm({
      title: "Delete this vendor?",
      message: `${shop.shopName} can't sign in any more and its products leave the shop. Its past orders stay. This can't be undone; to pause a shop, use Suspend.`,
      type: "error",
      confirmText: "Delete",
      cancelText: "Keep it",
      onConfirm: () => save(shop, "DELETE", () => removeVendor(shop.id), `${shop.shopName} is deleted.`, "Not deleted"),
    });

  return { busy, setStatus, remove };
}
