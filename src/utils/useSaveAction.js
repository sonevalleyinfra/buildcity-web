import { useState } from "react";
import { useAlert } from "../context/AlertContext";

/**
 * Runs a save and shows why it failed. busy: the key of the save that is running, or null.
 * run(key, action, title) resolves to true only when it was saved, so a form closes only then:
 *   if (await run("add", () => addCoupon(form))) setForm(EMPTY);
 */
export default function useSaveAction() {
  const { showAlert } = useAlert();
  const [busy, setBusy] = useState(null);
  const run = async (key, action, title = "Not saved") => {
    if (busy !== null) return false;
    setBusy(key);
    try {
      await action();
      return true;
    } catch (err) {
      if (!err.cancelled) showAlert({ title, message: err.message || "Please try again.", type: "error" });
      return false;
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}
