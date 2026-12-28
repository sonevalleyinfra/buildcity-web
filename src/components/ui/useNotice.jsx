import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";

const SHOWN_MS = 5000;

/**
 * A short message that goes away by itself: what was saved. const [notice, say] = useNotice(); put {notice} on the page
 * and call say("Saved. Customers now see ₹298."). For something the person has to act on, use a pop-up.
 * It steps aside while a form is open, so that it never covers a field.
 */
export default function useNotice() {
  const [text, setText] = useState("");
  useEffect(() => {
    if (!text) return undefined;
    const timer = setTimeout(() => setText(""), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [text]);

  // Always on the page, so that a screen reader notices when the text comes
  const notice = createPortal(
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[60] flex justify-center px-4 in-[body:has([data-form-sheet])]:hidden md:bottom-8">
      {text && <p key={text} className="vendor-rise max-w-md rounded-xl bg-navy-950 px-4 py-3 text-[15px] font-medium leading-snug text-white shadow-[0_16px_40px_-12px_rgba(15,23,42,0.6)]">{text}</p>}
    </div>,
    document.body
  );
  return [notice, useCallback((next) => setText(next), [])];
}
