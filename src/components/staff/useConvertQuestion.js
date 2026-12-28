import { useAlert } from "../../context/AlertContext";

/** A number that already belongs to a customer can become a shop's or a rep's, but only after this question: true or false */
export default function useConvertQuestion() {
  const { showConfirm } = useAlert();
  return (message) =>
    new Promise((resolve) => {
      showConfirm({ title: "Convert customer?", message, confirmText: "Convert", type: "warning", onConfirm: () => resolve(true), onCancel: () => resolve(false) });
    });
}
