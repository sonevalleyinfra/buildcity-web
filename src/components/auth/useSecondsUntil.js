import { useEffect, useState } from "react";

/** An OTP can be asked for again after this time */
export const RESEND_AFTER_MS = 90 * 1000;

/** Whole seconds left until `time` (in ms since 1970), counting down; 0 when it is over */
export default function useSecondsUntil(time) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (time <= Date.now()) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= time) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, [time]);
  return Math.max(0, Math.ceil((time - now) / 1000));
}
