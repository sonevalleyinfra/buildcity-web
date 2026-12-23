import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

const PAUSE_MS = 250;

/**
 * The text of a search box that drives the Search page. What is typed shows at once; the address (?q=) follows after
 * a short pause and replaces the history entry, so results update while typing and Back leaves the page in one step.
 * live: false on other pages, where the box only searches when submitted.
 * Returns [text, setText, searchNow].
 */
export default function useSearchText(live = true) {
  const [params, setParams] = useSearchParams();
  const inAddress = live ? (params.get("q") || "").trim() : "";
  const [text, setText] = useState(inAddress);
  const written = useRef(null);

  const searchNow = useCallback(
    (value) => {
      const q = value.trim();
      written.current = q;
      setParams(q ? { q } : {}, { replace: true });
    },
    [setParams]
  );

  // The address changed some other way (a link, Back, the page's other search box): show that.
  // Our own write is skipped, or a letter typed just after it would be lost.
  useEffect(() => {
    if (!live) return;
    if (written.current === inAddress) {
      written.current = null;
      return;
    }
    setText((typed) => (typed.trim() === inAddress ? typed : inAddress));
  }, [live, inAddress]);

  useEffect(() => {
    if (!live || text.trim() === inAddress) return undefined;
    const timer = setTimeout(() => searchNow(text), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [live, text, inAddress, searchNow]);

  return [text, setText, searchNow];
}
