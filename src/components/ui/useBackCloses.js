import { useEffect, useRef } from "react";

// While something is open on top of the page, one Back press (the browser's or Android's) closes it and stays on the page.
// It works by adding an entry to the browser's history when the layer opens, and taking it off again when it closes.
const open = new Set();
let leaving = null; // the entry a layer that just closed is about to take off

if (typeof window !== "undefined") {
  // A link inside a layer leaves its entry behind. Coming back to one with nothing open goes one further, to the page itself.
  window.addEventListener("popstate", () => {
    if (window.history.state?.layer && open.size === 0 && !leaving) window.history.back();
  });
}

/** Android's Back button. In the apps it does not go through the browser's history. */
function useAndroidBack(isOpen, latest) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handle = () => {
      latest.current();
      return true;
    };
    window.__buildcity_modal_back_handler = handle;
    return () => {
      if (window.__buildcity_modal_back_handler === handle) window.__buildcity_modal_back_handler = null;
    };
  }, [isOpen, latest]);
}

/** hasEntry: the layer is part of the page's own address or state (the login sheet), so Back closes it already. */
export default function useBackCloses(isOpen, onClose, hasEntry = false) {
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  });
  useAndroidBack(isOpen, latest);

  useEffect(() => {
    if (!isOpen || hasEntry) return undefined;
    const layer = leaving?.layer || `${Date.now()}-${Math.random()}`;
    if (leaving) {
      // Another layer closed in the same moment: its entry serves this one
      clearTimeout(leaving.timer);
      leaving = null;
    } else {
      window.history.pushState({ ...window.history.state, layer }, "");
    }
    open.add(layer);

    const onPop = () => {
      if (window.history.state?.layer === layer) return; // back from a page further on
      open.delete(layer);
      latest.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (!open.delete(layer) || window.history.state?.layer !== layer) return;
      const timer = setTimeout(() => {
        if (window.history.state?.layer === layer) window.history.back();
        // The popstate this causes comes later: until then the entry still counts as being left
        setTimeout(() => (leaving = null), 50);
      }, 0);
      leaving = { layer, timer };
    };
  }, [isOpen, hasEntry]);
}
