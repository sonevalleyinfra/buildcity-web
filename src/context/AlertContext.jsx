import { createContext, useContext, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import useBackCloses from "../components/ui/useBackCloses";

const AlertContext = createContext(null);

const WARNING = <><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" /><path d="M12 9v4M12 17h.01" /></>;
const LOOKS = {
  success: { colours: "bg-emerald-50 text-emerald-700", icon: <path d="m5 12.5 4.5 4.5L19 7.5" /> },
  warning: { colours: "bg-amber-50 text-amber-700", icon: WARNING },
  error: { colours: "bg-rose-50 text-rose-700", icon: WARNING },
  info: { colours: "bg-cement-100 text-navy-950", icon: <><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></> },
};
// A button that takes something away is red
const TAKES_AWAY = /^(delete|remove|cancel|suspend|disable|leave|yes, delete)/i;

const button = "min-h-12 flex-1 cursor-pointer rounded-xl px-4 text-[15px] font-semibold transition-[background-color,transform] active:scale-[0.98]";

function Popup({ title, message, type, isConfirm, buttonText, confirmText, cancelText, onYes, onClose }) {
  const id = useId();
  const ref = useRef(null);
  const { colours, icon } = LOOKS[type] || LOOKS.warning;

  // The browser's own dialog: it lies above every sheet, keeps the focus, and gives it back
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useBackCloses(true, onClose);

  return (
    <dialog
      ref={ref} role="alertdialog" aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className="vendor-rise m-auto w-[calc(100%-2rem)] max-w-[400px] rounded-2xl bg-white p-0 text-left text-slate-900 shadow-[0_32px_64px_-16px_rgba(15,23,42,0.4)] backdrop:bg-slate-950/50"
    >
      <div className="p-5 sm:p-6">
        <span className={`flex h-11 w-11 items-center justify-center rounded-full ${colours}`}>
          <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icon}</svg>
        </span>
        <h2 id={`${id}-title`} className="mt-4 text-lg font-semibold leading-snug text-navy-950">{title}</h2>
        <p id={`${id}-text`} className="mt-1.5 whitespace-pre-line break-words text-[15px] leading-relaxed text-slate-600">{message}</p>
        <div className="mt-6 flex gap-3">
          {isConfirm ? (
            <>
              <button type="button" onClick={onClose} className={`${button} bg-cement-100 text-navy-950 hover:bg-cement-200`}>{cancelText}</button>
              <button type="button" onClick={onYes} className={`${button} text-white ${TAKES_AWAY.test(confirmText) ? "bg-rose-600 hover:bg-rose-700" : "bg-navy-950 hover:bg-navy-900"}`}>{confirmText}</button>
            </>
          ) : (
            <button type="button" onClick={onClose} className={`${button} bg-navy-950 text-white hover:bg-navy-900`}>{buttonText}</button>
          )}
        </div>
      </div>
    </dialog>
  );
}

export function AlertProvider({ children }) {
  const [popup, setPopup] = useState(null);

  /** showAlert({ title, message, type, buttonText }), or showAlert(message, title, type). type: success, warning, error, info */
  const showAlert = (first, title, type) => {
    const given = typeof first === "object" && first !== null ? first : { message: first, title, type };
    const kind = given.type || "warning";
    setPopup({
      type: kind,
      title: given.title || (kind === "success" ? "Done" : "Notice"),
      message: String(given.message || ""),
      buttonText: given.buttonText || "Understood",
    });
  };

  const showConfirm = ({ title, message, type = "warning", confirmText = "Yes, go on", cancelText = "Cancel", onConfirm, onCancel }) => {
    setPopup({ isConfirm: true, type, title: title || "Are you sure?", message: message || "", confirmText, cancelText, onConfirm, onCancel });
  };

  // The pop-up goes first, so that the answer can open the next one
  const answer = (action) => {
    setPopup(null);
    try {
      action?.();
    } catch (err) {
      console.error("Pop-up action failed:", err);
    }
  };

  return (
    <AlertContext.Provider value={{ showAlert, showConfirm }}>
      {children}
      {popup && createPortal(<Popup {...popup} onYes={() => answer(popup.onConfirm)} onClose={() => answer(popup.onCancel)} />, document.body)}
    </AlertContext.Provider>
  );
}

export function useAlert() {
  const ctx = useContext(AlertContext);
  if (!ctx) throw new Error("useAlert must be used within AlertProvider");
  return ctx;
}
