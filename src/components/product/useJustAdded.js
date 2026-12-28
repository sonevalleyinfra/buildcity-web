import { useEffect, useRef, useState } from "react";

/** [justAdded, flash]: true for a moment after flash(), for the "Added to Cart" button */
export default function useJustAdded() {
  const [justAdded, setJustAdded] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const flash = () => {
    setJustAdded(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setJustAdded(false), 1500);
  };
  return [justAdded, flash];
}
