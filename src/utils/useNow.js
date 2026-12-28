import { useEffect, useState } from "react";

/** The time, renewed every minute, so that "12m ago" stays true while a page is open */
export default function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
