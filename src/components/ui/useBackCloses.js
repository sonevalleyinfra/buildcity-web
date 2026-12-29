import { useEffect, useRef } from "react";

// While something is open on top of the page, one Back press (the browser's or Android's) closes it and stays on the page.
// Each open layer adds an entry to the browser's history, { layer, depth }, and takes it off again when it closes.
const open = new Set();
// The entry of a layer that has just closed, until it is off the history. waiting: layers that opened in the meantime.
let leaving = null;

const depthNow = () => (window.history.state?.layer ? window.history.state.depth : 0);

function arrive() {
  const { waiting, late } = leaving;
  clearTimeout(late);
  leaving = null;
  waiting.forEach((enter) => setTimeout(enter, 0)); // once every open layer has seen the step back
}

if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    if (leaving?.stepped) arrive();
    // A link inside a layer, or two layers closed in the same moment, leave an entry of nothing behind: one further
    const { layer } = window.history.state || {};
    if (layer && !open.has(layer) && !leaving) window.history.back();
  });
}

/** Android's Back button. In the apps it does not go through the browser's history. */
const onTop = []; // what closes each open layer, the uppermost last
function setAndroidBack() {
  window.__buildcity_modal_back_handler = onTop.length === 0 ? null : () => {
    onTop[onTop.length - 1]();
    return true;
  };
}

/**
 * onClose may return false: the layer asks first and stays open.
 * hasEntry: the layer is part of the page's own address or state (the login sheet), so Back closes it already.
 */
export default function useBackCloses(isOpen, onClose, hasEntry = false) {
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  });

  useEffect(() => {
    if (!isOpen) return undefined;
    const close = () => latest.current();
    onTop.push(close);
    setAndroidBack();
    return () => {
      onTop.splice(onTop.indexOf(close), 1);
      setAndroidBack();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || hasEntry) return undefined;
    let layer = `${Date.now()}-${Math.random()}`;
    let depth = 0;
    const enter = () => {
      if (!open.has(layer)) return;
      depth = depthNow() + 1;
      window.history.pushState({ ...window.history.state, layer, depth }, "");
    };
    if (leaving && !leaving.stepped) {
      // Another layer closed in the same moment: its entry serves this one
      clearTimeout(leaving.timer);
      ({ layer, depth } = leaving);
      leaving = null;
      open.add(layer);
    } else {
      open.add(layer);
      if (leaving) leaving.waiting.push(enter);
      else enter();
    }

    const onPop = () => {
      if (!depth || depthNow() >= depth) return; // back from a layer above this one, or from a page further on
      open.delete(layer);
      if (latest.current() !== false) return;
      open.add(layer);
      enter();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (!open.delete(layer) || window.history.state?.layer !== layer) return;
      const step = () => {
        if (window.history.state?.layer !== layer) return void (leaving = null);
        leaving.stepped = true;
        leaving.late = setTimeout(arrive, 500); // should the browser never answer
        window.history.back();
      };
      leaving = { layer, depth, waiting: [], timer: setTimeout(step, 0) };
    };
  }, [isOpen, hasEntry]);
}
