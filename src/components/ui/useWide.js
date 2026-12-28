import { useSyncExternalStore } from "react";

const QUERY = "(min-width: 64rem)"; // where Tailwind's lg: begins
const subscribe = (onChange) => {
  const query = window.matchMedia(QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

/** Is the window as wide as a computer's? For a part that may be on the page only once; for looks use lg: classes. */
export default function useWide() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches);
}
