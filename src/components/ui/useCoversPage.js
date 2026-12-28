import { useLayoutEffect } from "react";

const above = new Map(); // element → how many layers lie on top of it
function cover(el, by) {
  above.set(el, (above.get(el) || 0) + by);
  el.inert = above.get(el) > 0;
}

/**
 * For a sheet that is not a <dialog> because a new order's message has to stay in reach above it. Give its outermost
 * element, a child of the body, ref and data-sheet. The page and the sheets below can't be reached while it is open;
 * the focus goes into it, and back to where it was when it closes.
 */
export default function useCoversPage(ref) {
  useLayoutEffect(() => {
    const layer = ref.current;
    const from = document.activeElement;
    const below = [...document.body.children].filter((el) => el !== layer && (el.id === "root" || el.hasAttribute("data-sheet")));
    below.forEach((el) => cover(el, 1));
    layer.focus({ preventScroll: true });
    return () => {
      below.forEach((el) => cover(el, -1));
      if (from?.isConnected) from.focus({ preventScroll: true });
    };
  }, [ref]);
}
